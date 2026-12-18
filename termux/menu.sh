#!/usr/bin/env bash

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

ENV_FILE="$ROOT_DIR/.env"
PID_FILE="$ROOT_DIR/data/wabot.pid"
LOG_FILE="$ROOT_DIR/data/termux.log"

if [ ! -f "$ENV_FILE" ]; then
  cp .env.example .env
fi

wake_lock() {
  command -v termux-wake-lock >/dev/null 2>&1 && termux-wake-lock >/dev/null 2>&1 || true
}

wake_unlock() {
  command -v termux-wake-unlock >/dev/null 2>&1 && termux-wake-unlock >/dev/null 2>&1 || true
}

quote_env() {
  local value="${1//\\/\\\\}"
  value="${value//\"/\\\"}"
  printf '"%s"' "$value"
}

get_env() {
  local key="$1" line
  line="$(grep -m1 "^${key}=" "$ENV_FILE" 2>/dev/null || true)"
  line="${line#"$key="}"
  line="${line%$'\r'}"
  if [[ "$line" == \"*\" ]]; then
    line="${line:1:${#line}-2}"
    line="${line//\\\"/\"}"
    line="${line//\\\\/\\}"
  fi
  printf '%s' "$line"
}

set_env() {
  local key="$1" value tmp
  value="$(quote_env "$2")"
  tmp="$(mktemp)"
  KEY="$key" VAL="$value" awk '
    BEGIN { found = 0 }
    index($0, ENVIRON["KEY"] "=") == 1 { print ENVIRON["KEY"] "=" ENVIRON["VAL"]; found = 1; next }
    { print }
    END { if (!found) print ENVIRON["KEY"] "=" ENVIRON["VAL"] }
  ' "$ENV_FILE" > "$tmp"
  mv "$tmp" "$ENV_FILE"
}

ask_value() {
  local label="$1" key="$2" current new
  current="$(get_env "$key")"
  echo
  echo "$label"
  if [ -n "$current" ]; then
    printf 'Valor actual: %s\n' "$current"
    read -r -p "Nuevo valor (Enter = mantener, . = borrar): " new || return 0
    if [ "$new" = "." ]; then
      set_env "$key" ""
      echo "Valor borrado."
    elif [ -n "$new" ]; then
      set_env "$key" "$new"
      echo "Valor guardado."
    fi
  else
    read -r -p "Valor (Enter = dejar vacío): " new || return 0
    set_env "$key" "$new"
    echo "Valor guardado."
  fi
}

ask_secret() {
  local label="$1" key="$2" current new
  current="$(get_env "$key")"
  echo
  echo "$label"
  if [ -n "$current" ]; then
    echo "Valor actual: (configurado)"
    read -r -p "Nueva clave (Enter = mantener, . = borrar): " new || return 0
    if [ "$new" = "." ]; then
      set_env "$key" ""
      echo "Clave borrada."
    elif [ -n "$new" ]; then
      set_env "$key" "$new"
      echo "Clave guardada."
    fi
  else
    read -r -p "Clave (Enter = dejar vacía): " new || return 0
    if [ "$new" = "." ]; then new=""; fi
    set_env "$key" "$new"
    if [ -n "$new" ]; then
      echo "Clave guardada."
    else
      echo "Sin clave: se usará la IA gratuita."
    fi
  fi
}

configurar_basico() {
  echo
  echo "== Datos básicos =="
  echo "Los números van solo con dígitos e incluyen el código de país."
  ask_value "OWNER_NUMBER: tu número personal (usa los comandos de dueño)." "OWNER_NUMBER"
  ask_value "PAIRING_NUMBER: número del bot que vas a vincular (vacío = QR)." "PAIRING_NUMBER"
  ask_value "PREFIX: prefijos de comandos separados por coma (ej. .,/)." "PREFIX"
  ask_value "TZ: zona horaria (ej. America/Mexico_City)." "TZ"

  local owner pairing prefix
  owner="$(get_env OWNER_NUMBER)"
  owner="${owner//[^0-9]/}"
  set_env OWNER_NUMBER "$owner"

  pairing="$(get_env PAIRING_NUMBER)"
  pairing="${pairing//[^0-9]/}"
  set_env PAIRING_NUMBER "$pairing"

  prefix="$(get_env PREFIX)"
  if [ -z "$prefix" ]; then
    set_env PREFIX ".,/"
  fi

  echo
  if [ -z "$owner" ]; then
    echo "Aviso: OWNER_NUMBER quedó vacío; no podrás usar comandos de dueño."
  fi
  echo "Datos básicos guardados."
}

configurar_apariencia() {
  echo
  echo "== Apariencia y stickers =="
  ask_value "BOT_NAME: nombre del bot en el menú y en los logs." "BOT_NAME"
  ask_value "BOT_EMOJI: emoji que acompaña el nombre." "BOT_EMOJI"
  ask_value "MENU_GREETING: saludo del menú (ej. Hola)." "MENU_GREETING"
  ask_value "MENU_INTRO: texto opcional debajo del saludo." "MENU_INTRO"
  ask_value "STICKER_PACK: nombre del pack por defecto." "STICKER_PACK"
  ask_value "STICKER_AUTHOR: autor por defecto de los stickers." "STICKER_AUTHOR"
  echo
  echo "Apariencia y stickers guardados."
}

elegir_enfoque() {
  local actual opcion
  actual="$(get_env ENFOQUE)"
  echo
  echo "== Enfoque del bot =="
  echo "1) grupos   - administración de grupos, moderación, stickers y utilidades (recomendado)"
  echo "2) personal - stickers, descargas, IA, recordatorios, clima, traductor, QR y encuestas"
  echo "3) empresa  - IA, traductor, QR, encuestas, recordatorios, clima, descargas y estadísticas"
  echo "Actual: ${actual:-grupos}"
  read -r -p "Elige 1, 2 o 3 (Enter = mantener): " opcion || return 0
  case "$opcion" in
    1) set_env ENFOQUE "grupos"; echo "Enfoque guardado: grupos" ;;
    2) set_env ENFOQUE "personal"; echo "Enfoque guardado: personal" ;;
    3) set_env ENFOQUE "empresa"; echo "Enfoque guardado: empresa" ;;
    "") echo "Se mantiene el enfoque actual." ;;
    *) echo "Opción no válida; no se cambió el enfoque." ;;
  esac
}

configurar_opcionales() {
  echo
  echo "== Opcionales =="
  ask_value "DEFAULT_CITY: ciudad para .clima cuando no escribes una." "DEFAULT_CITY"
  ask_secret "AI_API_KEY: clave de IA para quitar el límite gratuito (opcional)." "AI_API_KEY"
  ask_value "AI_PERSONALITY: cómo quieres que responda la IA (opcional)." "AI_PERSONALITY"
  echo
  echo "Opcionales guardados."
}

ver_config() {
  echo
  echo "== Configuración actual (.env) =="
  local key
  for key in OWNER_NUMBER PAIRING_NUMBER PREFIX TZ BOT_NAME BOT_EMOJI MENU_GREETING MENU_INTRO ENFOQUE STICKER_PACK STICKER_AUTHOR DEFAULT_CITY AI_PERSONALITY; do
    printf '%s=%s\n' "$key" "$(get_env "$key")"
  done
  if [ -n "$(get_env AI_API_KEY)" ]; then
    echo "AI_API_KEY=(configurada)"
  else
    echo "AI_API_KEY=(vacía)"
  fi
}

require_ready() {
  if ! command -v node >/dev/null 2>&1 || [ ! -d node_modules ]; then
    echo "Faltan dependencias. Ejecuta primero la opción 1 (instalar o reparar)."
    return 1
  fi
  if [ ! -f "$ENV_FILE" ]; then
    cp .env.example .env
  fi
  if [ -z "$(get_env OWNER_NUMBER)" ]; then
    echo "Aviso: OWNER_NUMBER está vacío; los comandos de dueño no van a funcionar."
  fi
  return 0
}

pid_activo() {
  if [ -f "$PID_FILE" ]; then
    local pid
    pid="$(cat "$PID_FILE" 2>/dev/null || true)"
    if [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null; then
      printf '%s' "$pid"
      return 0
    fi
  fi
  return 1
}

iniciar_primer_plano() {
  require_ready || return 0
  local pid
  if pid="$(pid_activo)"; then
    echo "El bot ya está corriendo (PID $pid). Detenlo antes de iniciar en primer plano."
    return 0
  fi
  rm -f "$PID_FILE"
  mkdir -p data
  wake_lock
  node --import tsx src/index.ts &
  pid=$!
  echo "$pid" > "$PID_FILE"
  echo "Bot iniciado (PID $pid). Presiona Ctrl+C para detenerlo y volver al menú."
  trap 'kill "$pid" 2>/dev/null || true; rm -f "$PID_FILE"; wake_unlock' INT TERM
  wait "$pid" 2>/dev/null || true
  trap - INT TERM
  rm -f "$PID_FILE"
  wake_unlock
  echo
  echo "El bot se detuvo."
}

iniciar_segundo_plano() {
  require_ready || return 0
  local pid
  if pid="$(pid_activo)"; then
    echo "El bot ya está corriendo (PID $pid)."
    return 0
  fi
  rm -f "$PID_FILE"
  mkdir -p data
  wake_lock
  if command -v nohup >/dev/null 2>&1; then
    nohup node --import tsx src/index.ts >> "$LOG_FILE" 2>&1 < /dev/null &
  else
    node --import tsx src/index.ts >> "$LOG_FILE" 2>&1 < /dev/null &
  fi
  pid=$!
  echo "$pid" > "$PID_FILE"
  sleep 1
  if pid_activo >/dev/null; then
    echo "Bot iniciado en segundo plano (PID $pid)."
    echo "Logs: $LOG_FILE"
    echo "En la primera vinculación, abre los logs para ver el código o el QR."
  else
    echo "El bot no arrancó. Revisa los logs:"
    tail -n 20 "$LOG_FILE" 2>/dev/null || true
    rm -f "$PID_FILE"
    wake_unlock
  fi
}

ver_logs() {
  mkdir -p data
  touch "$LOG_FILE"
  echo "Mostrando logs en vivo (Ctrl+C para volver al menú)..."
  tail -n 40 -f "$LOG_FILE"
}

mostrar_estado() {
  local pid
  echo
  if pid="$(pid_activo)"; then
    echo "Bot corriendo (PID $pid)."
  else
    echo "Bot detenido."
  fi
  echo "Log: $LOG_FILE"
  if [ -f "$LOG_FILE" ]; then
    echo "Últimas líneas:"
    tail -n 5 "$LOG_FILE"
  fi
}

detener_bot() {
  local pid i
  if ! pid="$(pid_activo)"; then
    echo "El bot no está corriendo."
    rm -f "$PID_FILE"
    wake_unlock
    return 0
  fi
  kill "$pid" 2>/dev/null || true
  for i in 1 2 3 4 5 6 7 8 9 10; do
    if ! kill -0 "$pid" 2>/dev/null; then
      break
    fi
    sleep 1
  done
  if kill -0 "$pid" 2>/dev/null; then
    kill -9 "$pid" 2>/dev/null || true
  fi
  rm -f "$PID_FILE"
  wake_unlock
  echo "Bot detenido."
}

actualizar_bot() {
  if [ -d .git ] && command -v git >/dev/null 2>&1; then
    echo "Actualizando código..."
    git pull --ff-only || echo "No se pudo actualizar con git; se continúa con el código actual."
  fi
  bash termux/install.sh
}

mostrar_menu() {
  echo
  echo "=================================="
  echo " wabot en Termux"
  echo "=================================="
  echo "1) Instalar o reparar dependencias"
  echo "2) Configurar datos básicos"
  echo "3) Configurar apariencia y stickers"
  echo "4) Elegir enfoque (grupos / personal / empresa)"
  echo "5) Configurar opcionales (ciudad e IA)"
  echo "6) Ver configuración actual"
  echo "7) Iniciar bot en primer plano"
  echo "8) Iniciar bot en segundo plano"
  echo "9) Ver logs en vivo"
  echo "10) Estado del bot"
  echo "11) Detener bot"
  echo "12) Actualizar código y dependencias"
  echo "0) Salir"
  echo
}

while true; do
  mostrar_menu
  read -r -p "Elige una opción: " opcion || break
  case "${opcion:-}" in
    1) bash termux/install.sh ;;
    2) configurar_basico ;;
    3) configurar_apariencia ;;
    4) elegir_enfoque ;;
    5) configurar_opcionales ;;
    6) ver_config ;;
    7) iniciar_primer_plano ;;
    8) iniciar_segundo_plano ;;
    9) ver_logs ;;
    10) mostrar_estado ;;
    11) detener_bot ;;
    12) actualizar_bot ;;
    0|q|salir) break ;;
    *) echo "Opción no válida." ;;
  esac
  if [ "${opcion:-}" != "0" ]; then
    echo
    read -r -p "Presiona Enter para continuar..." _ || break
  fi
done
