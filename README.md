# AlpineFilm Web

Frontend de espectador para el backend existente. Incluye acceso con la cuenta de AlpineFilm, catálogo, búsqueda, Mi lista, temporadas, reproducción y progreso. La sesión se mantiene en memoria durante la visita.

## Configurar el preview

1. En Alpine, consulta `tailscale serve status` y comprueba si `curl -f http://127.0.0.1:3000/api/v1/health` responde. Si responde y el puerto HTTPS de Serve está libre, usa `tailscale serve --bg 3000`. Si el backend escucha exclusivamente en la IP Tailscale, configura primero un proxy local hacia esa IP, por ejemplo Caddy en `127.0.0.1:3001` hacia `100.98.115.100:3000`, y apunta Serve a 3001. Así se mantiene la ruta que usa el APK. Respeta cualquier configuración Serve existente.
2. Comprueba la URL HTTPS que indique Serve desde un dispositivo autorizado, abriendo `/api/v1/health`. Usa Serve privado.
3. Importa este repositorio en Vercel. Define `ALPINEFILM_API_URL` con esa URL HTTPS terminada en `/api/v1`. El valor es visible en el navegador. El proyecto compila con `npm run build` y publica `dist`.
4. Añade el origen exacto de Vercel a `CORS_ORIGINS` del backend, separado por coma si ya existen otros orígenes. Usa el dominio de preview que realmente abrirás o un alias estable. Reinicia AlpineFilm después de guardar ese cambio.
5. Abre el preview con Tailscale conectado. Si el navegador pide permiso de red local, concédelo para ese sitio. Prueba inicio de sesión, búsqueda, portadas, reproducción, saltos de posición y siguiente capítulo.

El navegador conecta directamente con Alpine, incluso para los videos. La compatibilidad de cada archivo depende de los códecs que admite el navegador.

## Desarrollo local

```sh
ALPINEFILM_API_URL=https://tu-servidor.ts.net/api/v1 npm run build
python3 -m http.server 4173 --bind 127.0.0.1 --directory dist
```

Para este flujo añade también `http://127.0.0.1:4173` a los orígenes autorizados.

socat TCP4-LISTEN:3001,b
ind=127.0.0.1,reuseaddr,fork TCP4:LA_IP_TAILSCALE:3000