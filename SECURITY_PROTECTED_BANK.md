# Protección de «Preguntas reales examen final 2026»

## Objetivo

La tarjeta de este banco se protege de forma independiente. Los demás bancos del simulador conservan su funcionamiento público actual.

La protección no depende de ocultar la tarjeta ni de cifrar datos en el navegador. El código del backend ya está preparado para validar la contraseña en una Cloud Function y entregar las preguntas solo tras verificarla. Al completar la configuración descrita abajo, la contraseña y las 21 preguntas quedarán almacenadas en Firebase Secret Manager. Hasta entonces, la protección todavía no estará activa en producción.

## Qué queda protegido

- La contraseña no está escrita en `index.html`, en los archivos JavaScript ni en GitHub.
- El JSON fue retirado de la rama actual `main` y su ruta quedó excluida mediante `.gitignore`; el historial anterior todavía necesita purgarse.
- La función está preparada para exigir una sesión Firebase autenticada, validar la contraseña en el servidor y aplicar un límite de cinco intentos fallidos por IP, con bloqueo de 15 minutos. Estos controles entrarán en vigor después de desplegarla.
- La tarjeta mantiene su rótulo y los otros bancos no solicitan contraseña.

## Requisitos previos para desplegar

1. Tener Node.js 22 y Firebase CLI instalados.
2. Tener acceso de propietario o editor al proyecto Firebase `esbas-2026`. Cloud Functions for Firebase requiere que el proyecto use el plan Blaze (pago por uso); configura una alerta de presupuesto en Google Cloud antes del despliegue. La función limita sus instancias a tres, pero eso no sustituye una alerta de facturación.
3. Habilitar **Authentication > Sign-in method > Anonymous** en Firebase Console. El acceso anónimo se usa para identificar y limitar los intentos de visitantes públicos; no sustituye a la contraseña.
4. Proteger la colección de control de intentos en las Firestore Rules actuales. Dentro de `match /databases/{database}/documents`, incluye:

```text
match /_protectedExamAttemptLimits/{attemptId} {
  allow read, write: if false;
}
```

Importante: Firestore combina permisos de bloques `match` coincidentes; una regla general que permita acceso también puede abrir esta colección aunque agregues la regla anterior. Revisa las reglas actuales y asegúrate de que no exista un permiso general que conceda lectura o escritura a `_protectedExamAttemptLimits`. No reemplaces las reglas existentes del simulador sin revisarlas. La función usa Firebase Admin y puede acceder a la colección del servidor.

5. Recuperar el archivo JSON original de las 21 preguntas, usa el archivo que te dejo adjunto en esta conversación. No volver a subirlo a GitHub.

## Configurar los secretos

Desde la carpeta raíz del repositorio, ejecutar:

```powershell
firebase functions:secrets:set ESBAS_EXAM_PASSWORD --project esbas-2026
```

Cuando Firebase lo solicite, ingresar una contraseña NUEVA de al menos 16 caracteres. No reutilizar un PIN de cuatro dígitos ni una contraseña usada en otros servicios. No compartirla en chats ni guardarla en el repositorio.

Descarga el archivo original y guárdalo temporalmente dentro de la carpeta `data` del repositorio local con este nombre exacto:

`data/ESBAS-2026-Preguntas-Reales-Examen-Final-2026.json`

Ese nombre está incluido en `.gitignore` para evitar que se vuelva a subir a GitHub. Después, desde la raíz del repositorio, ejecuta:

```powershell
firebase functions:secrets:set ESBAS_EXAM_BANK_JSON --data-file "data/ESBAS-2026-Preguntas-Reales-Examen-Final-2026.json" --project esbas-2026
```

El archivo debe ser el arreglo JSON completo con los campos `pregunta`, `alternativas.A`, `alternativas.B`, `alternativas.C`, `alternativas.D` y `respuesta_correcta`. Una vez confirmado que se creó el secreto, puedes borrar esa copia local.

## Desplegar la función

```powershell
cd functions
npm install
cd ..
firebase deploy --only functions:esbas-protected-bank:getProtectedRealFinal2026Bank --project esbas-2026
```

Se despliega únicamente la función nueva `getProtectedRealFinal2026Bank`; no se debe ejecutar un despliegue global de todas las funciones porque el código fuente de las funciones anteriores no está en este repositorio.

## Verificación posterior

1. Abrir la página publicada y seleccionar la tarjeta protegida.
2. Comprobar que solicita contraseña.
3. Probar una contraseña incorrecta: no debe mostrar preguntas.
4. Probar la contraseña correcta: debe cargar el banco y permitir iniciar el simulacro.
5. Abrir la dirección antigua del JSON: debe devolver 404 después de retirar el archivo del repositorio.
6. Probar cinco contraseñas erróneas: la función debe bloquear nuevos intentos durante 15 minutos.

## Retirar el archivo del historial de Git

Borrar el archivo de la rama actual no elimina las versiones anteriores. Para retirar ese archivo de los commits históricos se necesita reescribir el historial local y hacer un force-push. GitHub advierte que también pueden quedar copias en clones, forks y cachés; los compañeros que hayan clonado el repositorio deben limpiar sus copias. Consulta la guía oficial: https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository

Después de confirmar que los secretos ya están guardados en Firebase, coordina una ventana en la que nadie haga commits ni pushes al repositorio. La reescritura cambia los hashes de commits y puede afectar ramas protegidas, tags y solicitudes de cambios abiertas. Sigue el procedimiento oficial de GitHub y revisa el resultado antes de forzar los cambios:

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

4. Comprueba que el archivo ya no aparece en el historial. Revisa también el informe de `git-filter-repo` y cuántas solicitudes de cambios se verán afectadas. Si el resultado no coincide con lo esperado, detente y no continúes.

5. `git-filter-repo` puede eliminar el remoto por seguridad. Vuelve a registrarlo y, solo después de revisar los cambios, actualiza todas las ramas y etiquetas:

```powershell
git remote add origin https://github.com/SOMERITO/Simulacro-ESBAS-2026.git
git push --force --mirror origin
```

Puede ser necesario desactivar temporalmente la protección contra force-push de las ramas. No permitas que compañeros vuelvan a subir clones antiguos: deben volver a clonar o limpiar sus ramas antes de colaborar. GitHub explica que clones, forks, hashes de commits y vistas en caché pueden conservar copias; revisa su guía oficial antes y después del procedimiento: https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository

No ejecutes esta purga hasta confirmar que el banco y la nueva contraseña ya están guardados de forma segura en Firebase.
## Límites reales

Una persona que obtenga la contraseña puede compartirla. Después de un desbloqueo correcto, las preguntas necesariamente se descargan a la memoria del navegador autorizado y podrían copiarse desde las herramientas de desarrollo. La medida impide que alguien obtenga el banco directamente desde los archivos públicos o sin conocer la contraseña; no impide la redistribución por parte de una persona autorizada.
