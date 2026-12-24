# App nativa de iPhone

La misma app web dentro de un contenedor nativo ([Capacitor](https://capacitorjs.com)), más lo que la PWA
no puede hacer. Requiere Xcode y un iPhone con iOS 18 o posterior.

```bash
pnpm ios:sync    # compila la web en dist-native/ y la copia al proyecto de Xcode
pnpm ios:open    # abre el proyecto en Xcode, para desarrollar o probar en el simulador
```

La app lleva los archivos web dentro y no se actualiza sola como la PWA: después de cambiar código hay que volver a
instalarla. El catálogo también es el del día en que se compiló.

## Instalar en el iPhone

```bash
pnpm ios:sync
xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Release \
  -destination generic/platform=iOS -derivedDataPath /tmp/watch-order-ios -allowProvisioningUpdates build
~/projects/apps-iphone/firmar.py instalar /tmp/watch-order-ios/Build/Products/Release-iphoneos/App.app
```

`firmar.py` es un script de este Mac, fuera del repositorio: guarda la app compilada, la firma, la instala y le renueva
la firma antes de que caduque. **No instalar con Run en Xcode la versión de uso diario:** el número de versión no cambia, así
que la siguiente renovación volvería a poner la última que se instaló con el script.

## Qué añade

- **Widget "Qué sigue"** (inicio y pantalla de bloqueo), con botón para marcar como visto.
- **Siri y Atajos:** "¿Qué sigue en Watch Order?" o en una franquicia concreta.
- **Avisos de estrenos** programados por el teléfono: funcionan sin conexión, sin cuenta y sin push.
- Accesos rápidos en el ícono, vibración al marcar y menú de compartir del sistema.

## Cómo está hecho

- `__NATIVE__` (vite.config.ts) vale `true` solo con `--mode native`. En la web, todo lo nativo desaparece del bundle.
- `/api` se llama en producción (`.env.native`) con el cliente HTTP del sistema: no hace falta abrir CORS.
- `src/features/native/NativeSync.tsx` calcula lo que muestran el widget y Siri y lo guarda en el App Group
  `group.dev.wxlter.watchorder`. La forma del JSON está en `src/lib/native/snapshot.ts` y en
  `ios/App/Shared/Snapshot.swift`: cambian juntas.
- Lo marcado desde el widget queda pendiente en el App Group y **se guarda en la cuenta la próxima vez que se abre la app**.
- `ios/App/CapApp-SPM/Package.swift` y `ios/App/App/public` los genera `cap sync`.

## Inicio de sesión con Google

Google no permite iniciar sesión dentro de un contenedor web: se usa la hoja segura del sistema
(`ios/App/App/WatchOrderPlugin.swift`) y el resultado se pasa a Firebase.

La app está registrada en Firebase (proyecto `watchlist-97b25`, ID `dev.wxlter.watchorder`) y su `CLIENT_ID` está en
`VITE_GOOGLE_IOS_CLIENT_ID`, en `.env.native`. Es un identificador público, no un secreto. Si cambia el ID de la app,
hay que registrarla otra vez y copiar el `CLIENT_ID` nuevo de su `GoogleService-Info.plist`.

La clave web de Firebase solo admite los dominios de la web y rechaza a la app (`auth/permission-denied-on-the-service`).
La app usa la suya, en `.env.native.local` (fuera de git): `VITE_FIREBASE_API_KEY` con el `API_KEY` que da
`firebase apps:sdkconfig IOS`.

## Límites de la cuenta gratuita de Apple

- La firma caduca a los 7 días. `firmar.py` la renueva solo si el Mac tiene la sesión iniciada y el iPhone está cerca;
  `firmar.py estado` dice cuándo caduca. Los datos se conservan.
- No hay avisos push.
- Caben 3 apps firmadas así en el iPhone.
