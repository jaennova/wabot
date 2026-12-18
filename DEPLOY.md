# Deploy en GCP e2-micro (Always Free)

Guía para correr wabot 24/7 en una VM gratuita de Google Cloud. La instancia
`e2-micro` de Always Free incluye 1 vCPU compartida, 1 GB de RAM y 30 GB de
disco estándar, en `us-central1`, `us-west1` o `us-east1`. Requiere cuenta de
facturación con tarjeta; revisa en la consola que los límites sigan vigentes.

> La salida de red gratuita es limitada (alrededor de 1 GB al mes desde
> Norteamérica). Los comandos de texto gastan muy poco; descargar muchos
> videos o audios puede superar el límite y generar cargos. Configura una
> alerta de presupuesto en Billing.

## 1. Crear la VM

Con `gcloud` (o desde la consola con esos mismos valores):

```bash
gcloud compute instances create wabot \
  --zone=us-central1-a \
  --machine-type=e2-micro \
  --image-family=ubuntu-2404-lts-amd64 \
  --image-project=ubuntu-os-cloud \
  --boot-disk-size=30GB \
  --boot-disk-type=pd-standard
```

No hace falta abrir puertos HTTP/HTTPS: el bot solo hace conexiones salientes.
El firewall predeterminado deja SSH para administrar la VM.

```bash
gcloud compute ssh wabot --zone=us-central1-a
```

## 2. Instalar Docker y swap

```bash
sudo apt-get update
sudo apt-get install -y ca-certificates curl git
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin
sudo usermod -aG docker "$USER"
```

Cierra sesión SSH y entra de nuevo para que aplique el grupo `docker`.

Con 1 GB de RAM conviene agregar 2 GB de swap para `ffmpeg` y `yt-dlp`:

```bash
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

## 3. Subir el proyecto

Si el repo es privado, la forma más simple es copiarlo desde tu computadora:

```bash
# En tu computadora, dentro de ~/Projects/wabot
tar --exclude=node_modules --exclude=auth --exclude=data --exclude=.env -czf /tmp/wabot.tgz .
gcloud compute scp /tmp/wabot.tgz wabot:~/ --zone=us-central1-a
gcloud compute ssh wabot --zone=us-central1-a --command='mkdir -p ~/wabot && tar -xzf ~/wabot.tgz -C ~/wabot'
```

También puedes clonar el repo en la VM con una deploy key o un token de GitHub.

## 4. Configurar `.env`

```bash
cd ~/wabot
cp .env.example .env
nano .env
```

Valores importantes:

- `OWNER_NUMBER`: tu número personal con código de país, solo dígitos.
- `PAIRING_NUMBER`: el número del bot (el secundario). Con esto la terminal
  muestra un código de 8 dígitos en vez de QR, ideal para ver en `docker logs`.
- `TZ`: tu zona horaria, por ejemplo `America/Mexico_City`.
- `ENFOQUE`: `grupos` (por defecto), `personal` o `empresa`. Cambia qué
  comandos tiene disponibles el bot.
- `BOT_NAME`, `BOT_EMOJI`, `MENU_GREETING`, `STICKER_PACK`, `STICKER_AUTHOR`:
  personalización sencilla.
- `AI_API_KEY`, `AI_PERSONALITY`, `DEFAULT_CITY`: opcionales.

Los textos de bienvenida, despedida, reglas y moderación no van en `.env`:
son por grupo y se configuran dentro de cada grupo con sus comandos.

## 5. Levantar el bot

```bash
docker compose up -d --build
docker compose logs -f
```

En los logs aparece el código de vinculación. En el teléfono del bot:
WhatsApp → Ajustes → Dispositivos vinculados → Vincular un dispositivo →
Vincular con número de teléfono. Si prefieres QR, deja `PAIRING_NUMBER` vacío
y mira los logs en una terminal compatible.

La sesión queda en el volumen `wabot_auth` y la configuración/packs/logs en
`wabot_data`. No borres esos volúmenes: si se pierde `auth`, hay que vincular
el número de nuevo.

## Operación

```bash
docker compose logs -f                 # ver logs
docker compose restart                 # reiniciar
docker compose up -d --build           # reconstruir tras actualizar código
docker volume ls | grep wabot          # ver volúmenes
```

Actualizar código: sube el proyecto de nuevo con `scp` (o `git pull` si
clonaste el repo) y ejecuta `docker compose up -d --build`.

Respaldo rápido de los volúmenes (opcional):

```bash
docker run --rm -v wabot_auth:/data -v "$PWD":/backup alpine tar czf /backup/auth.tgz -C /data .
docker run --rm -v wabot_data:/data -v "$PWD":/backup alpine tar czf /backup/data.tgz -C /data .
```

## Alternativa sin Docker (systemd)

Instala Node 22, `ffmpeg` y `yt-dlp` en la VM, copia el proyecto sin
`node_modules` ni `auth`/`data`, ejecuta `npm ci` y crea
`/etc/systemd/system/wabot.service`:

```ini
[Unit]
Description=wabot
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
WorkingDirectory=/home/USUARIO/wabot
Environment=NODE_ENV=production
ExecStart=/usr/bin/npm start
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now wabot
journalctl -u wabot -f
```

## Alternativa en Android (Termux)

Para correr el bot en el teléfono sin servidor, la rama `termux` trae
instalador y menú de configuración. Ver [`TERMUX.md`](TERMUX.md).

## Notas

- Amplify no sirve para este bot: Lambda no mantiene un proceso always-on ni
  guarda `auth/`/`data/` de forma persistente.
- Ajusta el presupuesto en GCP Billing para avisar si algo sale del Always
  Free. Las condiciones de la capa gratuita pueden cambiar.
- La primera vez que se vinculan desde una IP nueva, WhatsApp puede pedir
  confirmación en el teléfono del bot.
