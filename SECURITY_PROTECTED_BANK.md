# Protección del banco «Preguntados»

## Objetivo

Solo la cuenta Firebase autorizada podrá abrir el banco «Preguntados». Los otros bancos del simulador siguen siendo públicos y no requieren iniciar sesión.

La tarjeta usa una instancia independiente de Firebase Authentication. El usuario ingresa su correo y contraseña habituales de Firebase; el servidor recibe el token de sesión, comprueba el correo contra una autorización guardada en Firebase Secret Manager y solo entonces devuelve las preguntas. La contraseña personal nunca se guarda en el repositorio ni se configura como secreto de Cloud Functions.

## Qué queda protegido

- El acceso a Preguntados se concede solo al correo configurado en `ESBAS_PROTECTED_OWNER_EMAIL`.
- La validación se realiza en Firebase Cloud Functions; ocultar la tarjeta o comprobar un correo solo en el navegador no sería suficiente.
- Los visitantes siguen usando el acceso anónimo habitual para los demás bancos. La autenticación personal de Preguntados está aislada y no cambia esa sesión pública.
- Cinco solicitudes no autorizadas de una misma cuenta/IP dentro de la ventana configurada provocan un bloqueo de 15 minutos.
- El JSON actualizado de las 39 preguntas no debe volver a publicarse en GitHub. Fue retirado de la rama actual `main`; el historial anterior todavía necesita purgarse.

## Requisitos previos

1. Tener Node.js 22 y Firebase CLI instalados.
2. Tener acceso de propietario o editor al proyecto Firebase `esbas-2026`. Cloud Functions for Firebase requiere que el proyecto use el plan Blaze (pago por uso); configura una alerta de presupuesto en Google Cloud antes del despliegue.
3. En Firebase Console, entra a **Authentication > Sign-in method** y verifica:
   - **Email/Password** debe estar habilitado para permitir iniciar sesión con tu cuenta.
   - **Anonymous** debe permanecer habilitado para que el acceso público de los otros bancos siga funcionando. No lo desactives.
4. La cuenta que usarás debe existir en **Authentication > Users** del proyecto `esbas-2026`. Utiliza el mismo correo que ya tienes registrado para entrar al simulador.
5. Proteger la colección de control de intentos en las Firestore Rules actuales. Dentro de `match /databases/{database}/documents`, incluye:

```text
match /_protectedExamAttemptLimits/{attemptId} {
  allow read, write: if false;
}
```

Importante: Firestore combina permisos de bloques `match` coincidentes; una regla general que permita acceso también puede abrir esta colección aunque agregues la regla anterior. Revisa las reglas actuales y asegúrate de que no exista un permiso general que conceda lectura o escritura a `_protectedExamAttemptLimits`. No reemplaces las reglas existentes del simulador sin revisarlas. La función usa Firebase Admin y puede acceder a la colección del servidor.

6. Recupera el archivo actualizado de Preguntados con las 39 preguntas adjunto en esta conversación. Guárdalo temporalmente en tu copia local del repositorio con este nombre exacto:

`data/ESBAS-2026-Preguntas-Reales-Examen-Final-2026.json`

Este nombre está incluido en `.gitignore` para evitar que se vuelva a subir a GitHub.

## Configurar la cuenta autorizada

Desde la raíz del repositorio local, ejecuta:

```powershell
firebase functions:secrets:set ESBAS_PROTECTED_OWNER_EMAIL --project esbas-2026
```

Cuando Firebase solicite el valor, escribe el correo exacto de tu cuenta registrada en **Firebase Authentication > Users**. No escribas aquí la contraseña de tu cuenta.

## Guardar el banco privado

Desde la raíz del repositorio, ejecuta:

```powershell
firebase functions:secrets:set ESBAS_EXAM_BANK_JSON --data-file "data/ESBAS-2026-Preguntas-Reales-Examen-Final-2026.json" --project esbas-2026
```

El archivo contiene 39 preguntas y debe ser el arreglo JSON completo con los campos `pregunta`, `alternativas.A`, `alternativas.B`, `alternativas.C`, `alternativas.D` y `respuesta_correcta`. Una vez confirmado que se creó el secreto, puedes borrar la copia local.

No configures `ESBAS_EXAM_PASSWORD`: el diseño nuevo ya no utiliza una contraseña compartida. El acceso se realiza con tu propia cuenta Firebase.

## Desplegar la función

```powershell
cd functions
npm install
cd ..
firebase deploy --only functions:esbas-protected-bank:getProtectedRealFinal2026Bank --project esbas-2026
```

Se despliega únicamente la función nueva `getProtectedRealFinal2026Bank`; no se debe ejecutar un despliegue global de todas las funciones porque el código fuente de las funciones anteriores no está en este repositorio.

## Verificación posterior

1. Abrir la página publicada y seleccionar **Preguntados**.
2. Confirmar que solicita correo y contraseña de Firebase.
3. Iniciar sesión con la cuenta cuyo correo se configuró en `ESBAS_PROTECTED_OWNER_EMAIL`: debe cargar el banco.
4. Iniciar sesión con otra cuenta Firebase válida: debe mostrar que esa cuenta no está autorizada y no debe devolver preguntas.
5. Usar una cuenta o contraseña de inicio de sesión inválida: Firebase debe rechazar el acceso antes de invocar la función.
6. Verificar que los otros bancos siguen abriéndose sin iniciar sesión.
7. Abrir la dirección anterior del JSON: debe devolver 404 después de que GitHub Pages publique la retirada del archivo.

## Retirar el archivo del historial de Git

Borrar el archivo de la rama actual no elimina las versiones anteriores. Para retirar el archivo de los commits históricos se necesita reescribir el historial local y hacer un force-push. GitHub advierte que también pueden quedar copias en clones, forks y cachés; los compañeros que hayan clonado el repositorio deben limpiar sus copias. Consulta la guía oficial: https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository

Después de confirmar que el banco ya está guardado en Firebase Secret Manager, coordina una ventana en la que nadie haga commits ni pushes al repositorio. La reescritura cambia los hashes de commits y puede afectar ramas protegidas, tags y solicitudes de cambios abiertas:

1. Instala `git-filter-repo` versión 2.47 o posterior.
2. Clona el repositorio y entra a la carpeta:

```powershell
git clone https://github.com/SOMERITO/Simulacro-ESBAS-2026.git
cd Simulacro-ESBAS-2026
```

3. Elimina el archivo de todas las referencias históricas:

```powershell
git filter-repo --sensitive-data-removal --invert-paths --path data/ESBAS-2026-Preguntas-Reales-Examen-Final-2026.json
```

4. Comprueba que el archivo ya no aparece en el historial. Si el resultado no coincide con lo esperado, detente y no continúes.
5. `git-filter-repo` puede eliminar el remoto por seguridad. Vuelve a registrarlo y, solo después de revisar el resultado, actualiza todas las ramas y etiquetas:

```powershell
git remote add origin https://github.com/SOMERITO/Simulacro-ESBAS-2026.git
git push --force --mirror origin
```

Puede ser necesario desactivar temporalmente la protección contra force-push. No permitas que compañeros vuelvan a subir clones antiguos: deben volver a clonar o limpiar sus ramas antes de colaborar. GitHub explica que clones, forks, hashes de commits y vistas en caché pueden conservar copias; revisa su guía oficial antes y después del procedimiento.

No ejecutes esta purga hasta confirmar que el banco ya está guardado en Firebase Secret Manager.

## Límites reales

Una persona que obtenga las credenciales de la cuenta autorizada podría iniciar sesión y compartir el contenido después de recibirlo. Una vez que las preguntas se entregan a un navegador autorizado, pueden copiarse desde ese dispositivo. Esta medida impide que otras cuentas Firebase del proyecto abran Preguntados, pero no evita la redistribución voluntaria de las preguntas por quien sí está autorizado.
