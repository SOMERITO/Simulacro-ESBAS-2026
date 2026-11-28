"use strict";

const crypto = require("node:crypto");
const admin = require("firebase-admin");
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { defineSecret } = require("firebase-functions/params");

if (!admin.apps.length) {
  admin.initializeApp();
}

const db = admin.firestore();
const PROTECTED_OWNER_EMAIL = defineSecret("ESBAS_PROTECTED_OWNER_EMAIL");
const EXAM_BANK_JSON = defineSecret("ESBAS_EXAM_BANK_JSON");

const REGION = "us-central1";
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;
const ATTEMPT_WINDOW_MINUTES = 15;
const MAX_BANK_BYTES = 50000;

function sha256(value) {
  return crypto.createHash("sha256").update(value, "utf8").digest();
}

function getAttemptDocumentId(uid, ip) {
  // No guardamos la IP en claro en Firestore.
  return sha256(uid + "|" + (ip || "ip-no-disponible")).toString("hex");
}

async function assertNotRateLimited(attemptRef) {
  const snapshot = await attemptRef.get();
  const blockedUntil = snapshot.get("blockedUntil");
  if (blockedUntil && blockedUntil.toMillis() > Date.now()) {
    throw new HttpsError(
      "resource-exhausted",
      "Se alcanzó el límite de intentos. Vuelve a intentarlo dentro de 15 minutos."
    );
  }
}

async function registerFailedAttempt(attemptRef) {
  return db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(attemptRef);
    const now = Date.now();
    const previousWindow = snapshot.get("windowStartedAt");
    const previousWindowMs = previousWindow ? previousWindow.toMillis() : 0;
    const isSameWindow =
      previousWindowMs > 0 &&
      now - previousWindowMs < ATTEMPT_WINDOW_MINUTES * 60 * 1000;

    const attempts = (isSameWindow ? Number(snapshot.get("failedAttempts") || 0) : 0) + 1;
    const windowStartedAt = isSameWindow ? previousWindow : admin.firestore.Timestamp.fromMillis(now);
    const update = {
      failedAttempts: attempts,
      windowStartedAt,
      lastAttemptAt: admin.firestore.Timestamp.fromMillis(now)
    };

    if (attempts >= MAX_FAILED_ATTEMPTS) {
      update.blockedUntil = admin.firestore.Timestamp.fromMillis(
        now + LOCKOUT_MINUTES * 60 * 1000
      );
    } else {
      update.blockedUntil = admin.firestore.FieldValue.delete();
    }

    transaction.set(attemptRef, update, { merge: true });
    return attempts;
  });
}

function parseAndValidateBank(rawValue) {
  if (Buffer.byteLength(rawValue, "utf8") > MAX_BANK_BYTES) {
    throw new HttpsError("internal", "La configuración del banco protegido supera el tamaño permitido.");
  }

  let bank;
  try {
    bank = JSON.parse(rawValue);
  } catch (_error) {
    throw new HttpsError("internal", "El banco protegido no está configurado como JSON válido.");
  }

  const validQuestion = (item) =>
    item &&
    typeof item.pregunta === "string" &&
    item.pregunta.trim().length > 0 &&
    item.alternativas &&
    ["A", "B", "C", "D"].every(
      (key) =>
        typeof item.alternativas[key] === "string" &&
        item.alternativas[key].trim().length > 0
    ) &&
    typeof item.respuesta_correcta === "string" &&
    ["A", "B", "C", "D"].includes(item.respuesta_correcta.trim().toUpperCase());

  if (!Array.isArray(bank) || bank.length === 0 || !bank.every(validQuestion)) {
    throw new HttpsError(
      "internal",
      "El banco protegido no cumple la estructura esperada de pregunta, cuatro alternativas y respuesta."
    );
  }

  return bank;
}

exports.getProtectedRealFinal2026Bank = onCall(
  {
    region: REGION,
    timeoutSeconds: 20,
    memory: "256MiB",
    maxInstances: 3,
    secrets: [PROTECTED_OWNER_EMAIL, EXAM_BANK_JSON]
  },
  async (request) => {
    if (!request.auth || !request.auth.uid) {
      throw new HttpsError(
        "unauthenticated",
        "Debes iniciar una sesión para solicitar el banco protegido."
      );
    }

    const configuredOwnerEmail = String(PROTECTED_OWNER_EMAIL.value() || "").trim().toLowerCase();
    if (!configuredOwnerEmail || !configuredOwnerEmail.includes("@")) {
      throw new HttpsError(
        "failed-precondition",
        "La cuenta autorizada para Preguntados aún no está configurada."
      );
    }

    const authenticatedEmail = String(request.auth.token?.email || "").trim().toLowerCase();

    const ip = request.rawRequest?.ip || "";
    const attemptId = getAttemptDocumentId(request.auth.uid, ip);
    const attemptRef = db.collection("_protectedExamAttemptLimits").doc(attemptId);

    await assertNotRateLimited(attemptRef);

    if (authenticatedEmail !== configuredOwnerEmail) {
      const attempts = await registerFailedAttempt(attemptRef);
      if (attempts >= MAX_FAILED_ATTEMPTS) {
        throw new HttpsError(
          "resource-exhausted",
          "Se alcanzó el límite de solicitudes no autorizadas. Vuelve a intentarlo dentro de 15 minutos."
        );
      }
      throw new HttpsError("permission-denied", "Esta cuenta no está autorizada para Preguntados.");
    }

    // La cuenta autorizada limpia el contador de intentos no autorizados.
    await attemptRef.delete();

    const questions = parseAndValidateBank(EXAM_BANK_JSON.value());
    return {
      questions,
      count: questions.length,
      bank: "real-final-2026"
    };
  }
);
