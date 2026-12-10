package com.minhasdespesas.app

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.app.NotificationManager
import android.content.ContentValues
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.MediaStore
import android.provider.Settings
import android.provider.Telephony
import android.webkit.JavascriptInterface
import android.webkit.JsResult
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.window.OnBackInvokedCallback
import android.window.OnBackInvokedDispatcher
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebMessageCompat
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONArray
import org.json.JSONObject
import java.lang.ref.WeakReference
import java.util.concurrent.Executors

class MainActivity : Activity() {
    private lateinit var web: WebView
    private lateinit var assetLoader: WebViewAssetLoader
    private var fileCallback: ValueCallback<Array<Uri>>? = null
    @Volatile
    private var pendingEditId: String? = null

    /** true enquanto a pagina principal da WebView for a do proprio app. */
    @Volatile
    private var pageIsApp = false
    private val secureExecutor = Executors.newSingleThreadExecutor()

    companion object {
        var current: WeakReference<MainActivity>? = null
        private const val REQ_SMS = 10
        private const val REQ_FILE = 11
        private const val APP_HOST = "appassets.androidplatform.net"
        private const val APP_ORIGIN = "https://$APP_HOST"
        private const val APP_URL = "$APP_ORIGIN/assets/index.html"
        private val SAVE_MIMES = setOf("application/json", "text/csv")

        private fun isAppUrl(url: String?): Boolean {
            val u = try { Uri.parse(url ?: return false) } catch (_: Exception) { return false }
            return u.scheme == "https" && u.host == APP_HOST
        }
    }

    // JavaScript e necessario: a interface inteira do app e a pagina local em assets. O risco de XSS e
    // tratado na pagina (CSP sem scripts inline, esc() em todo dado externo) e na ponte reduzida.
    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        Notifier.createChannel(this)
        secureExecutor.execute { FirestoreBgSync.migrateSecrets(applicationContext) }
        assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        // Inspecao pelo chrome://inspect so no build de debug; o release nunca abre a WebView para depuracao.
        if (BuildConfig.DEBUG) WebView.setWebContentsDebuggingEnabled(true)
        web = WebView(this)
        web.setBackgroundColor(Color.parseColor("#0B0C10"))
        setContentView(web)
        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        web.settings.allowFileAccess = false
        web.settings.allowContentAccess = true

        // Voltar: a partir do Android 13 o gesto e o botao passam pelo callback (o manifesto ativa
        // enableOnBackInvokedCallback); com targetSdk 36 o onBackPressed deixa de ser chamado nesses aparelhos.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            onBackInvokedDispatcher.registerOnBackInvokedCallback(
                OnBackInvokedDispatcher.PRIORITY_DEFAULT, OnBackInvokedCallback { handleBack() }
            )
        }

        // Ponte minima: StatusBridge so consulta permissoes e abre telas do sistema, nao devolve nem grava
        // dados, e cada metodo confere se a pagina atual e a do app. Tudo o que le ou grava dados (SMS,
        // capturas, token do Firebase, apps instalados, arquivos) passa pelo canal AndroidSecure abaixo.
        // A WebView so carrega os assets do app (links externos abrem fora) e a CSP do index.html proibe
        // iframes, scripts inline e scripts de outras origens.
        web.addJavascriptInterface(StatusBridge(), "Android") // safe-anything:ignore mobile.webview-js-bridge -- ponte reduzida a consultas de permissao, com origem conferida

        // Canal com origem garantida pelo Android: o objeto AndroidSecure so e injetado em frames da origem
        // do app, e o listener ainda confere a origem e se a mensagem veio do frame principal.
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(web, "AndroidSecure", setOf(APP_ORIGIN), SecureChannel())
        }

        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                assetLoader.shouldInterceptRequest(request.url)

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val url = request.url
                if (url.scheme == "https" && url.host == APP_HOST) return false
                // Fora do app, so links https seguem para o sistema; intent:, file:, content:, javascript: e
                // outros esquemas sao descartados.
                if (url.scheme == "https") openExternal(url)
                return true
            }

            override fun onPageStarted(view: WebView, url: String?, favicon: Bitmap?) {
                pageIsApp = isAppUrl(url)
                super.onPageStarted(view, url, favicon)
            }

            override fun doUpdateVisitedHistory(view: WebView, url: String?, isReload: Boolean) {
                pageIsApp = isAppUrl(url)
                super.doUpdateVisitedHistory(view, url, isReload)
            }
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onJsAlert(view: WebView?, url: String?, message: String?, result: JsResult): Boolean {
                if (isFinishing || isDestroyed) {
                    result.cancel()
                    return true
                }
                AlertDialog.Builder(this@MainActivity, android.R.style.Theme_DeviceDefault_Dialog_Alert)
                    .setTitle("Minhas Despesas")
                    .setMessage(message ?: "")
                    .setPositiveButton("OK") { _, _ -> result.confirm() }
                    .setOnCancelListener { result.cancel() }
                    .show()
                return true
            }

            override fun onJsConfirm(view: WebView?, url: String?, message: String?, result: JsResult): Boolean {
                if (isFinishing || isDestroyed) {
                    result.cancel()
                    return true
                }
                AlertDialog.Builder(this@MainActivity, android.R.style.Theme_DeviceDefault_Dialog_Alert)
                    .setTitle("Confirmação")
                    .setMessage(message ?: "")
                    .setPositiveButton("Confirmar") { _, _ -> result.confirm() }
                    .setNegativeButton("Cancelar") { _, _ -> result.cancel() }
                    .setOnCancelListener { result.cancel() }
                    .show()
                return true
            }

            override fun onShowFileChooser(view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
                fileCallback?.onReceiveValue(null)
                fileCallback = callback
                val pick = Intent(Intent.ACTION_GET_CONTENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = "application/json"
                }
                return try {
                    startActivityForResult(Intent.createChooser(pick, "Escolher backup"), REQ_FILE)
                    true
                } catch (_: Exception) {
                    fileCallback = null
                    false
                }
            }
        }
        web.loadUrl(APP_URL)
        handleIntent(intent)
    }

    override fun onDestroy() {
        secureExecutor.shutdown()
        super.onDestroy()
    }

    private fun handleIntent(intent: Intent?) {
        if (intent == null) return
        val notifId = intent.getIntExtra("notif_id", -1)
        if (notifId >= 0) {
            getSystemService(NotificationManager::class.java)?.cancel(notifId)
            intent.removeExtra("notif_id")
        }
        val editId = intent.getStringExtra("edit_id")
        if (!editId.isNullOrBlank()) {
            pendingEditId = editId.take(100)
            intent.removeExtra("edit_id")
        }
    }

    override fun onResume() {
        super.onResume()
        current = WeakReference(this)
        js("window.onPermissionResult&&onPermissionResult();window.onNativeSms&&onNativeSms()")
    }

    override fun onPause() {
        super.onPause()
        current = null
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleIntent(intent)
        notifyJs()
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == REQ_SMS) js("window.onPermissionResult&&onPermissionResult()")
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == REQ_FILE) {
            fileCallback?.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultCode, data))
            fileCallback = null
        }
    }

    // So no Android 10 a 12: do 13 em diante o voltar chega pelo OnBackInvokedCallback registrado no onCreate.
    @Deprecated("Deprecated in Java")
    @SuppressLint("GestureBackNavigation")
    override fun onBackPressed() = handleBack()

    /** Deixa a pagina fechar o que estiver aberto; se ela nao tratar o voltar, manda o app para o fundo. */
    private fun handleBack() {
        web.evaluateJavascript("window.handleBack ? window.handleBack() : 0") { result ->
            if (result != "1") moveTaskToBack(true)
        }
    }

    /** Abre um link https fora do app, apenas em apps que aceitam links da web (navegador e afins). */
    private fun openExternal(uri: Uri) {
        if (uri.scheme != "https" || uri.host.isNullOrBlank()) return
        val intent = Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE)
        try { startActivity(intent) } catch (_: Exception) { }
    }

    fun notifyJs() = runOnUiThread { js("window.onNativeSms&&onNativeSms()") }
    private fun js(code: String) { if (::web.isInitialized) web.evaluateJavascript(code, null) }
    private fun hasPerm(p: String) = checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED

    private fun askSms() {
        if (!BuildConfig.SMS_ENABLED) return
        val prefs = getSharedPreferences("app", MODE_PRIVATE)
        val asked = prefs.getBoolean("askedSms", false)
        if (asked && !hasPerm(Manifest.permission.RECEIVE_SMS) &&
            !shouldShowRequestPermissionRationale(Manifest.permission.RECEIVE_SMS)) {
            startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", packageName, null)))
            return
        }
        prefs.edit().putBoolean("askedSms", true).apply()
        val perms = mutableListOf(Manifest.permission.RECEIVE_SMS, Manifest.permission.READ_SMS)
        if (Build.VERSION.SDK_INT >= 33) perms.add(Manifest.permission.POST_NOTIFICATIONS)
        requestPermissions(perms.toTypedArray(), REQ_SMS)
    }

    private fun askPostNotifications() {
        if (Build.VERSION.SDK_INT < 33) return
        if (hasPerm(Manifest.permission.POST_NOTIFICATIONS)) return
        requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), REQ_SMS)
    }

    /** Ponte sincrona e sem dados: consultas de permissao e telas do sistema. */
    inner class StatusBridge {
        @JavascriptInterface
        fun isSmsSupported(): Boolean = pageIsApp && BuildConfig.SMS_ENABLED

        @JavascriptInterface
        fun hasSmsPermission(): Boolean =
            pageIsApp && BuildConfig.SMS_ENABLED && hasPerm(Manifest.permission.RECEIVE_SMS) && hasPerm(Manifest.permission.READ_SMS)

        @JavascriptInterface
        fun hasPostNotificationsPermission(): Boolean =
            pageIsApp && (Build.VERSION.SDK_INT < 33 || hasPerm(Manifest.permission.POST_NOTIFICATIONS))

        @JavascriptInterface
        fun requestPostNotifications() { if (pageIsApp) runOnUiThread { askPostNotifications() } }

        @JavascriptInterface
        fun hasNotificationAccess(): Boolean {
            if (!pageIsApp) return false
            val flat = Settings.Secure.getString(contentResolver, "enabled_notification_listeners") ?: ""
            return flat.contains(packageName)
        }

        @JavascriptInterface
        fun requestNotificationAccess() {
            if (!pageIsApp) return
            runOnUiThread {
                try {
                    startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
                } catch (_: Exception) {
                    try { startActivity(Intent(Settings.ACTION_SETTINGS)) } catch (_: Exception) {}
                }
            }
        }

        @JavascriptInterface
        fun requestSmsPermission() { if (pageIsApp) runOnUiThread { askSms() } }

        @JavascriptInterface
        fun openUrl(url: String) {
            if (!pageIsApp) return
            val uri = try { Uri.parse(url) } catch (_: Exception) { return }
            if (uri.scheme != "https") return
            runOnUiThread { openExternal(uri) }
        }
    }

    /**
     * Metodos que leem ou gravam dados, chamados por mensagens {id, method, args} do objeto AndroidSecure.
     * A resposta volta como {id, ok, result} ou {id, ok:false, error}.
     */
    inner class SecureChannel : WebViewCompat.WebMessageListener {
        // Falso positivo do lint: este listener so e registrado depois de isFeatureSupported(WEB_MESSAGE_LISTENER).
        @SuppressLint("RequiresFeature")
        override fun onPostMessage(
            view: WebView,
            message: WebMessageCompat,
            sourceOrigin: Uri,
            isMainFrame: Boolean,
            replyProxy: JavaScriptReplyProxy
        ) {
            if (!isMainFrame || sourceOrigin.scheme != "https" || sourceOrigin.host != APP_HOST || !pageIsApp) return
            val req = try { JSONObject(message.data ?: return) } catch (_: Exception) { return }
            val id = req.optLong("id", -1L)
            val method = req.optString("method")
            val args = req.optJSONArray("args") ?: JSONArray()
            secureExecutor.execute {
                val reply = JSONObject().put("id", id)
                try {
                    reply.put("ok", true).put("result", dispatch(method, args))
                } catch (e: Exception) {
                    reply.put("ok", false).put("error", e.javaClass.simpleName)
                }
                runOnUiThread { try { replyProxy.postMessage(reply.toString()) } catch (_: Exception) {} }
            }
        }

        private fun dispatch(method: String, a: JSONArray): Any = when (method) {
            "takePending" -> SmsStore.takeAll(this@MainActivity)
            "takeDismissed" -> SmsStore.takeDismissed(this@MainActivity)
            "takeEditTarget" -> (pendingEditId ?: "").also { pendingEditId = null }
            "readInbox" -> readInbox(a.optInt(0, 60).coerceIn(1, 365))
            "syncClassifierData" -> {
                ExpenseClassifier.syncFromJs(this@MainActivity, a.optString(0, "{}"), a.optString(1, "[]")); true
            }
            "syncFirebaseAuth" -> {
                FirestoreBgSync.saveAuth(this@MainActivity, a.optString(0), a.optString(1), a.optString(2), a.optString(3)); true
            }
            "clearFirebaseAuth" -> { FirestoreBgSync.clearAuth(this@MainActivity); true }
            "getPushFilterApps" -> PushAppFilter.listAppsJson(this@MainActivity)
            "setPushAppBlocked" -> { PushAppFilter.setBlocked(this@MainActivity, a.optString(0), a.optBoolean(1)); true }
            "saveFile" -> saveFile(a.optString(0), a.optString(1), a.optString(2))
            else -> throw IllegalArgumentException("metodo desconhecido")
        }
    }

    private fun readInbox(days: Int): String {
        val out = JSONArray()
        if (!BuildConfig.SMS_ENABLED || !hasPerm(Manifest.permission.READ_SMS)) return out.toString()
        val since = System.currentTimeMillis() - days.toLong() * 86_400_000L
        try {
            contentResolver.query(
                Telephony.Sms.Inbox.CONTENT_URI,
                arrayOf(Telephony.Sms.ADDRESS, Telephony.Sms.BODY, Telephony.Sms.DATE),
                "${Telephony.Sms.DATE} > ?", arrayOf(since.toString()), "${Telephony.Sms.DATE} DESC"
            )?.use { c ->
                while (c.moveToNext()) {
                    val body = c.getString(1) ?: continue
                    if (!SmsStore.looksFinancial(body)) continue
                    out.put(JSONObject().put("from", c.getString(0) ?: "").put("body", body).put("ts", c.getLong(2)))
                }
            }
        } catch (_: Exception) { }
        return out.toString()
    }

    private fun saveFile(name: String, content: String, mime: String): Boolean {
        val type = mime.substringBefore(';').trim().lowercase()
        if (type !in SAVE_MIMES) return false
        val safeName = name.replace(Regex("[^\\w.\\- ]"), "_").take(80).ifBlank { "minhas-despesas" }
        return try {
            val values = ContentValues().apply {
                put(MediaStore.Downloads.DISPLAY_NAME, safeName)
                put(MediaStore.Downloads.MIME_TYPE, type)
                put(MediaStore.Downloads.IS_PENDING, 1)
            }
            val uri = contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values) ?: return false
            contentResolver.openOutputStream(uri)?.use { it.write(content.toByteArray(Charsets.UTF_8)) }
            values.clear(); values.put(MediaStore.Downloads.IS_PENDING, 0)
            contentResolver.update(uri, values, null, null)
            true
        } catch (_: Exception) { false }
    }
}
