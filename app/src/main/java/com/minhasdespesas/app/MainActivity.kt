package com.minhasdespesas.app

import android.Manifest
import android.app.Activity
import android.app.AlertDialog
import android.app.KeyguardManager
import android.app.NotificationManager
import android.content.ContentValues
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.WindowManager
import android.view.View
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
import androidx.webkit.WebViewAssetLoader
import org.json.JSONArray
import org.json.JSONObject
import java.lang.ref.WeakReference

class MainActivity : Activity() {
    private lateinit var web: WebView
    private lateinit var assetLoader: WebViewAssetLoader
    private var fileCallback: ValueCallback<Array<Uri>>? = null
    @Volatile
    private var pendingEditId: String? = null
    @Volatile
    private var pendingAction: String? = null

    companion object {
        var current: WeakReference<MainActivity>? = null
        private const val REQ_SMS = 10
        private const val REQ_FILE = 11
        private const val REQ_UNLOCK = 12
        private const val APP_URL = "https://appassets.androidplatform.net/assets/index.html"
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // Esconde o conteudo no recents e bloqueia screenshots/gravacao de tela
        window.setFlags(WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE)
        Notifier.createChannel(this)
        ReminderScheduler.update(this)
        Thread { if (hasNotificationAccessNow()) awaitListener() }.start()
        assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        web = WebView(this)
        web.setBackgroundColor(Color.parseColor("#0B0C10"))
        setContentView(web)
        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        web.settings.allowFileAccess = false
        web.settings.allowContentAccess = true
        web.settings.mixedContentMode = android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW
        // A ponte so fica ao alcance do conteudo do proprio app: a WebView carrega apenas os assets em
        // appassets.androidplatform.net (links externos abrem fora, em shouldOverrideUrlLoading) e a CSP
        // do index.html proibe iframes, scripts inline e scripts de outras origens.
        web.addJavascriptInterface(Bridge(), "Android") // safe-anything:ignore mobile.webview-js-bridge

        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                assetLoader.shouldInterceptRequest(request.url)

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val url = request.url
                if (url.host == "appassets.androidplatform.net") return false
                if (url.scheme != "https" && url.scheme != "http") return true
                try { startActivity(Intent(Intent.ACTION_VIEW, url)) } catch (_: Exception) { }
                return true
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
                // JSON puro abre o seletor de JSON; extensoes (.ofx, .csv, .mdbackup) nao tem MIME conhecido, entao libera todos
                val accepts = params.acceptTypes?.filter { it.isNotBlank() } ?: emptyList()
                val jsonOnly = accepts.isNotEmpty() && accepts.all { it == "application/json" || it == ".json" }
                val pick = Intent(Intent.ACTION_GET_CONTENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = if (jsonOnly) "application/json" else "*/*"
                }
                return try {
                    startActivityForResult(Intent.createChooser(pick, "Escolher arquivo"), REQ_FILE)
                    true
                } catch (_: Exception) {
                    fileCallback = null
                    false
                }
            }
        }
        web.loadUrl(APP_URL)
        handleIntent(intent)
        if (isLockEnabled()) { web.visibility = View.INVISIBLE; locked = true }
    }

    // ---- Trava do app (PIN/biometria/padrao do aparelho) ----
    private var locked = false
    private var lastUnlockAt = 0L
    private val LOCK_GRACE_MS = 30_000L

    private fun isLockEnabled() = getSharedPreferences("app", MODE_PRIVATE).getBoolean("lock", false)
    private fun deviceSecure() = getSystemService(KeyguardManager::class.java)?.isDeviceSecure == true

    private fun requestUnlock() {
        if (!isLockEnabled() || !deviceSecure()) { unlocked(); return }
        val km = getSystemService(KeyguardManager::class.java)
        @Suppress("DEPRECATION")
        val i = km.createConfirmDeviceCredentialIntent("Minhas Despesas", "Confirme sua identidade para abrir o app")
        if (i == null) { unlocked(); return }
        try { startActivityForResult(i, REQ_UNLOCK) } catch (_: Exception) { unlocked() }
    }

    private fun unlocked() {
        locked = false
        lastUnlockAt = System.currentTimeMillis()
        if (::web.isInitialized) web.visibility = View.VISIBLE
        js("window.onNativeSms&&onNativeSms();window.onLaunchAction&&onLaunchAction()")
    }

    private fun handleIntent(intent: Intent?) {
        if (intent == null) return
        val notifId = intent.getIntExtra("notif_id", -1)
        if (notifId >= 0) {
            getSystemService(NotificationManager::class.java)?.cancel(notifId)
            intent.removeExtra("notif_id")
        }
        if (intent.getStringExtra("action") == "add") {
            pendingAction = "add"
            intent.removeExtra("action")
        }
        val editId = intent.getStringExtra("edit_id")
        if (!editId.isNullOrBlank() && Regex("^[A-Za-z0-9_-]{1,64}$").matches(editId)) {
            pendingEditId = editId
            intent.removeExtra("edit_id")
        }
    }

    override fun onResume() {
        super.onResume()
        current = WeakReference(this)
        if (isLockEnabled() && deviceSecure()) {
            if (!locked && System.currentTimeMillis() - lastUnlockAt > LOCK_GRACE_MS) {
                locked = true; web.visibility = View.INVISIBLE
            }
            if (locked) { requestUnlock(); return }
        } else if (locked) unlocked()
        js("window.onPermissionResult&&onPermissionResult();window.onNativeSms&&onNativeSms();window.onLaunchAction&&onLaunchAction()")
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
        if (requestCode == REQ_UNLOCK) {
            if (resultCode == RESULT_OK) unlocked() else finish()
            return
        }
        if (requestCode == REQ_FILE) {
            fileCallback?.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultCode, data))
            fileCallback = null
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        web.evaluateJavascript("window.handleBack ? window.handleBack() : 0") { result ->
            if (result != "1") moveTaskToBack(true)
        }
    }

    /**
     * Depois de atualizar/instalar o app o Android pode deixar o leitor de notificações sem conexão, mesmo com o acesso
     * concedido. Pede para reconectar; se não adiantar, desliga e liga o componente (o jeito que força o Android a religar).
     */
    private fun rebindListener() {
        try {
            val flat = Settings.Secure.getString(contentResolver, "enabled_notification_listeners") ?: ""
            if (flat.contains(packageName)) android.service.notification.NotificationListenerService.requestRebind(
                android.content.ComponentName(this, PushNotificationListener::class.java))
        } catch (_: Exception) {}
    }

    private fun hasNotificationAccessNow(): Boolean =
        (Settings.Secure.getString(contentResolver, "enabled_notification_listeners") ?: "").split(":").any { it.startsWith("$packageName/") }

    private fun toggleListenerComponent() {
        try {
            val cn = android.content.ComponentName(this, PushNotificationListener::class.java)
            packageManager.setComponentEnabledSetting(cn, PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP)
            packageManager.setComponentEnabledSetting(cn, PackageManager.COMPONENT_ENABLED_STATE_ENABLED, PackageManager.DONT_KILL_APP)
        } catch (_: Exception) {}
    }

    /** Espera (até ~8 s) o leitor conectar, religando-o se preciso. Chamar fora da thread principal. */
    private fun awaitListener(): PushNotificationListener? {
        fun waitFor(ms: Long): PushNotificationListener? {
            val end = System.currentTimeMillis() + ms
            while (System.currentTimeMillis() < end) { PushNotificationListener.instance?.let { return it }; Thread.sleep(150) }
            return PushNotificationListener.instance
        }
        PushNotificationListener.instance?.let { return it }
        rebindListener()
        waitFor(2500)?.let { return it }
        toggleListenerComponent()
        rebindListener()
        return waitFor(5000)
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

    inner class Bridge {
        @JavascriptInterface
        fun isLockAvailable(): Boolean = deviceSecure()

        @JavascriptInterface
        fun isLockEnabled(): Boolean = this@MainActivity.isLockEnabled()

        @JavascriptInterface
        fun setLockEnabled(on: Boolean) {
            if (on && !deviceSecure()) return
            getSharedPreferences("app", MODE_PRIVATE).edit().putBoolean("lock", on).apply()
            lastUnlockAt = System.currentTimeMillis()
        }

        @JavascriptInterface
        fun syncSnapshot(json: String) { Snapshot.save(this@MainActivity, json) }

        @JavascriptInterface
        fun getAlertPref(name: String): Boolean = AlertPrefs.enabled(this@MainActivity, name)

        @JavascriptInterface
        fun setAlertPref(name: String, on: Boolean) {
            AlertPrefs.set(this@MainActivity, name, on)
            if (name == AlertPrefs.REMINDERS) ReminderScheduler.update(this@MainActivity)
        }

        @JavascriptInterface
        fun isSmsSupported(): Boolean = BuildConfig.SMS_ENABLED

        @JavascriptInterface
        fun hasSmsPermission(): Boolean = BuildConfig.SMS_ENABLED && hasPerm(Manifest.permission.RECEIVE_SMS) && hasPerm(Manifest.permission.READ_SMS)

        @JavascriptInterface
        fun hasPostNotificationsPermission(): Boolean =
            Build.VERSION.SDK_INT < 33 || hasPerm(Manifest.permission.POST_NOTIFICATIONS)

        @JavascriptInterface
        fun requestPostNotifications() { runOnUiThread { askPostNotifications() } }

        @JavascriptInterface
        fun hasNotificationAccess(): Boolean {
            val pkg = packageName
            val flat = Settings.Secure.getString(contentResolver, "enabled_notification_listeners") ?: ""
            return flat.split(":").any { it.startsWith("$pkg/") }
        }

        @JavascriptInterface
        fun requestNotificationAccess() {
            runOnUiThread {
                try {
                    startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
                } catch (_: Exception) {
                    try {
                        startActivity(Intent(Settings.ACTION_SETTINGS))
                    } catch (_: Exception) {}
                }
            }
        }

        /** Lê as notificações que estão na tela agora. Devolve uma mensagem para mostrar ao usuário. */
        @JavascriptInterface
        fun scanActiveNotifications(): String {
            if (!hasNotificationAccess()) return "Ative primeiro o acesso às notificações."
            val l = awaitListener()
                ?: return "O Android não conectou o leitor. Desative e ative de novo o acesso às notificações em Configurações > Notificações > Acesso a notificações, e tente outra vez."
            return l.scanActive()
        }

        @JavascriptInterface
        fun getPushDiagnostics(): String = PushDiag.json(this@MainActivity)

        @JavascriptInterface
        fun clearPushDiagnostics() { PushDiag.clear(this@MainActivity) }

        @JavascriptInterface
        fun requestSmsPermission() { runOnUiThread { askSms() } }

        @JavascriptInterface
        fun openUrl(url: String) {
            if (!url.startsWith("https://")) return
            runOnUiThread {
                try {
                    startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                } catch (_: Exception) {}
            }
        }

        @JavascriptInterface
        fun takePending(): String = SmsStore.takeAll(this@MainActivity)

        @JavascriptInterface
        fun takeDismissed(): String = SmsStore.takeDismissed(this@MainActivity)

        /** Abre o seletor de contas Google. O resultado volta por window.onGoogleResult(idToken, erro). */
        @JavascriptInterface
        fun googleSignIn(webClientId: String) {
            if (!Regex("^[0-9]+-[a-z0-9]+\\.apps\\.googleusercontent\\.com$").matches(webClientId)) {
                js("window.onGoogleResult&&onGoogleResult('', 'ID de cliente inválido.')"); return
            }
            runOnUiThread {
                GoogleSignIn.start(this@MainActivity, webClientId) { token, err ->
                    js("window.onGoogleResult&&onGoogleResult(" + JSONObject.quote(token ?: "") + "," + JSONObject.quote(err ?: "") + ")")
                }
            }
        }

        @JavascriptInterface
        fun takeLaunchAction(): String {
            val a = pendingAction ?: ""
            pendingAction = null
            return a
        }

        @JavascriptInterface
        fun takeEditTarget(): String {
            val id = pendingEditId ?: ""
            pendingEditId = null
            return id
        }

        @JavascriptInterface
        fun syncClassifierData(merchantsJson: String, catsJson: String) {
            ExpenseClassifier.syncFromJs(this@MainActivity, merchantsJson, catsJson)
        }

        @JavascriptInterface
        fun syncFirebaseAuth(apiKey: String, projectId: String, uid: String, refreshToken: String) {
            FirestoreBgSync.saveAuth(this@MainActivity, apiKey, projectId, uid, refreshToken)
        }

        @JavascriptInterface
        fun clearFirebaseAuth() {
            FirestoreBgSync.clearAuth(this@MainActivity)
        }

        @JavascriptInterface
        fun getPushFilterApps(): String = PushAppFilter.listAppsJson(this@MainActivity)

        @JavascriptInterface
        fun setPushAppBlocked(pkg: String, blocked: Boolean) {
            PushAppFilter.setBlocked(this@MainActivity, pkg, blocked)
        }

        @JavascriptInterface
        fun isPushAppBlocked(pkg: String): Boolean = PushAppFilter.isBlocked(this@MainActivity, pkg)

        @JavascriptInterface
        fun readInbox(days: Int): String {
            val out = JSONArray()
            if (!hasPerm(Manifest.permission.READ_SMS)) return out.toString()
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

        @JavascriptInterface
        fun saveFile(name: String, content: String, mime: String): Boolean {
            return try {
                val values = ContentValues().apply {
                    put(MediaStore.Downloads.DISPLAY_NAME, name)
                    put(MediaStore.Downloads.MIME_TYPE, mime.substringBefore(';'))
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
}
