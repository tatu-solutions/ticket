#!/bin/bash
# ==============================================================================
# Script de Deploy Automático para Ambiente QaS - T-Desk (TatuSolutions)
# Caminho de Execução: /var/www/tdesk
# ==============================================================================

set -e # Parar em caso de erro

# Garantir Node/npm/pm2 no PATH em shells SSH não-interativos (ex.: NVM)
export PATH="/usr/local/bin:/usr/bin:/bin:$PATH"
if [ -s "$HOME/.nvm/nvm.sh" ]; then
  # shellcheck disable=SC1090
  . "$HOME/.nvm/nvm.sh"
fi

APP_DIR="/var/www/tdesk"
BRANCH="QaS"
API_URL="https://tdesk-backend.tatusolutions.com/api"

echo "=================================================="
echo "🚀 [$(date '+%Y-%m-%d %H:%M:%S')] INICIANDO DEPLOY AUTOMÁTICO (QAS)"
echo "Node: $(node -v 2>/dev/null || echo 'não encontrado') | npm: $(npm -v 2>/dev/null || echo 'não encontrado')"
echo "=================================================="

# 1. Garantir diretório do projeto
if [ ! -d "$APP_DIR" ]; then
  echo "📁 Criando diretório $APP_DIR..."
  mkdir -p "$APP_DIR"
fi

cd "$APP_DIR"

# 2. BACKEND
echo "⚙️ Atualizando Backend..."
cd "$APP_DIR/backend"

if [ -f "package.json" ]; then
  npm ci --omit=dev

  # Preservar .env se existir na VPS
  if [ ! -f ".env" ] && [ -f ".env.production.example" ]; then
    echo "⚠️ Arquivo .env não encontrado no backend. Copiando de .env.production.example..."
    cp .env.production.example .env
  fi

  # Reiniciar no PM2
  echo "🔄 Reiniciando processo PM2..."
  if command -v pm2 >/dev/null 2>&1; then
    pm2 reload ecosystem.config.cjs --update-env || pm2 start ecosystem.config.cjs
    pm2 save
  else
    echo "⚠️ PM2 não encontrado no PATH global. Tentando npx pm2..."
    npx pm2 reload ecosystem.config.cjs --update-env || npx pm2 start ecosystem.config.cjs
  fi

  # Healthcheck pós-deploy do backend (aguarda até 15s)
  echo "🩺 Verificando saúde da API em http://127.0.0.1:4003/api/health..."
  HEALTH_OK=0
  for i in 1 2 3 4 5; do
    if curl -fsS --max-time 3 "http://127.0.0.1:4003/api/health" >/dev/null 2>&1; then
      HEALTH_OK=1
      echo "✅ Backend saudável na tentativa $i/5!"
      break
    fi
    sleep 3
  done
  if [ "$HEALTH_OK" -ne 1 ]; then
    echo "❌ Falha no healthcheck do backend após reload PM2!"
    exit 1
  fi
fi

# 3. FRONTENDS (Compilação dos 4 Portais com VITE_API_URL de produção/QAS)

build_portal() {
  local portal_name="$1"
  local portal_path="$APP_DIR/$portal_name"

  echo "--------------------------------------------------"
  echo "🔨 Compilando: $portal_name"
  echo "--------------------------------------------------"

  if [ -d "$portal_path" ]; then
    cd "$portal_path"

    # Criar/atualizar .env de build para garantir que a URL correta seja embutida
    cat <<EOF > .env.production
VITE_API_URL=$API_URL
NODE_ENV=production
EOF

    npm ci
    VITE_API_URL="$API_URL" npm run build

    # Garantir permissões de leitura para o Nginx (www-data)
    chmod -R 755 "$portal_path/dist" 2>/dev/null || true
    echo "✅ Build de $portal_name concluído com sucesso!"
  else
    echo "⚠️ Diretório não encontrado: $portal_path"
  fi
}

build_portal "portalSaaS"
build_portal "portalOrganizaçãoTenant"
build_portal "portalClientEmpresa"
build_portal "portalBackofficeSis"

# 4. NGINX
echo "🌐 Verificando e recarregando Nginx..."
SUDO_CMD=""
if [ "$(id -u)" -ne 0 ] && command -v sudo >/dev/null 2>&1; then
  SUDO_CMD="sudo"
fi

if $SUDO_CMD nginx -t; then
  $SUDO_CMD systemctl reload nginx
  echo "✅ Nginx recarregado com sucesso!"
else
  echo "❌ Erro na configuração do Nginx! O Nginx não foi recarregado."
  exit 1
fi

echo "=================================================="
echo "🎉 DEPLOY DE QAS CONCLUÍDO COM SUCESSO!"
echo "Data: $(date)"
echo "=================================================="
