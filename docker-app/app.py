import os

# Configuramos Flask para servir archivos estáticos (tu frontend)
app = Flask(__name__, static_folder='web', static_url_path='')

@app.route('/')
def home():
    # Sirve el index.html de la carpeta web
    return send_from_directory(app.static_folder, 'index.html')

@app.route('/health')
def health():
    # Lee la variable de entorno (Paso 06)
    db_host = os.environ.get('DB_HOST', 'No configurado')
    return f"✅ Aplicación en línea. Conectada a BD en:✅ Aplicación en línea. Conectada a BD en:✅ Aplicación en línea. Conectada a BD en:✅ Aplicación en línea. Conectada a BD en:✅ Aplicación en línea. Conectada a BD en:✅ Aplicación en línea. Conectada a BD en: {db_host}"

if __name__ == '__main__':
    # Escucha en 0.0.0.0 para que Docker pueda mapear el puerto
    app.run(host='0.0.0.0', port=5000)