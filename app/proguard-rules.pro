# Metodos expostos ao JS via @JavascriptInterface precisam manter nome e assinatura
-keepclassmembers class com.minhasdespesas.app.MainActivity$Bridge {
    @android.webkit.JavascriptInterface <methods>;
}
-keepattributes JavascriptInterface
