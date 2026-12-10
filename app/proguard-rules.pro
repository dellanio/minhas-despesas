# Metodos chamados pela WebView por reflexao (ponte Android e canal AndroidSecure).
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-keepattributes JavascriptInterface
-keep class com.minhasdespesas.app.MainActivity$StatusBridge { *; }
-keep class com.minhasdespesas.app.MainActivity$SecureChannel { *; }

# Componentes declarados no AndroidManifest ja sao mantidos pelo AGP; nada mais a preservar.
# Mantem numeros de linha nos stack traces sem expor o nome original dos arquivos.
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile
