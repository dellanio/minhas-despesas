import java.util.Properties
import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    id("com.android.application")
}

val localProps = Properties().apply {
    val f = rootProject.file("local.properties")
    if (f.exists()) f.inputStream().use { load(it) }
}

android {
    namespace = "com.minhasdespesas.app"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.minhasdespesas.app"
        minSdk = 29
        targetSdk = 36
        versionCode = 3
        versionName = "1.2.0"
    }

    buildFeatures {
        buildConfig = true
    }

    androidResources {
        // Nenhuma configuracao de Firebase entra no APK: cada pessoa conecta o proprio projeto pelo
        // assistente do app. Um firebase-config.js antigo na pasta de assets e ignorado.
        ignoreAssetsPattern = "!firebase-config.js:!firebase-config.example.js:!.svn:!.git:!.ds_store:!*.scc:.*:<dir>_*:!CVS:!thumbs.db:!picasa.ini:!*~"
    }

    signingConfigs {
        // Chave pessoal para instalacao direta fora da loja (flavor direct).
        // Lida de local.properties (pessoal.*) ou das variaveis de ambiente PESSOAL_* (CI), fora do Git.
        create("pessoal") {
            val sf = localProps.getProperty("pessoal.storeFile") ?: System.getenv("PESSOAL_STORE_FILE")
            if (!sf.isNullOrBlank()) {
                storeFile = file(sf)
                storePassword = localProps.getProperty("pessoal.storePassword") ?: System.getenv("PESSOAL_STORE_PASSWORD") ?: ""
                keyAlias = localProps.getProperty("pessoal.keyAlias") ?: System.getenv("PESSOAL_KEY_ALIAS") ?: "despesas"
                keyPassword = localProps.getProperty("pessoal.keyPassword") ?: System.getenv("PESSOAL_KEY_PASSWORD") ?: ""
                storeType = "pkcs12"
            }
        }

        // Upload Keystore da Google Play (lida de local.properties ou variaveis de ambiente, fora do Git)
        create("playUpload") {
            val sf = localProps.getProperty("play.storeFile") ?: System.getenv("PLAY_STORE_FILE")
            if (!sf.isNullOrBlank()) {
                storeFile = file(sf)
                storePassword = localProps.getProperty("play.storePassword") ?: System.getenv("PLAY_STORE_PASSWORD") ?: ""
                keyAlias = localProps.getProperty("play.keyAlias") ?: System.getenv("PLAY_KEY_ALIAS") ?: "upload"
                keyPassword = localProps.getProperty("play.keyPassword") ?: System.getenv("PLAY_KEY_PASSWORD") ?: ""
                storeType = "pkcs12"
            }
        }
    }

    flavorDimensions += "distrib"
    productFlavors {
        create("direct") {
            dimension = "distrib"
            applicationId = "com.minhasdespesas.app"
            buildConfigField("boolean", "SMS_ENABLED", "true")
            val pessoalCfg = signingConfigs.getByName("pessoal")
            if (pessoalCfg.storeFile != null) {
                signingConfig = pessoalCfg
            }
        }
        create("play") {
            dimension = "distrib"
            applicationId = "com.planoplusdev.minhasdespesas"
            buildConfigField("boolean", "SMS_ENABLED", "false")
            val playCfg = signingConfigs.findByName("playUpload")
            if (playCfg?.storeFile != null) {
                signingConfig = playCfg
            }
        }
    }

    buildTypes {
        getByName("debug") {
            // Sem chave pessoal configurada, usa a chave de debug padrao do Android
            val pessoalCfg = signingConfigs.getByName("pessoal")
            if (pessoalCfg.storeFile != null) {
                signingConfig = pessoalCfg
            }
        }
        getByName("release") {
            // R8: remove codigo morto e ofusca. As regras em proguard-rules.pro mantem os metodos
            // @JavascriptInterface e o listener do canal seguro, chamados pela WebView por reflexao.
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    lint {
        // Lint roda no CI e reprova o build em qualquer erro. As verificacoes de seguranca abaixo sobem
        // de aviso para erro; os avisos restantes sao de estilo e versao e aparecem so no relatorio.
        checkReleaseBuilds = true
        abortOnError = true
        warningsAsErrors = false
        error += setOf(
            "JavascriptInterface", "SetJavaScriptEnabled", "AddJavascriptInterface", "ExportedReceiver",
            "ExportedService", "ExportedContentProvider", "UnsafeProtectedBroadcastReceiver", "HardcodedDebugMode",
            "AllowBackup", "SetWorldReadable", "SetWorldWritable", "WorldReadableFiles", "WorldWriteableFiles",
            "TrustAllX509TrustManager", "BadHostnameVerifier", "SSLCertificateSocketFactoryGetInsecure",
            "UnsafeDynamicallyLoadedCode", "UnspecifiedImmutableFlag", "PackagedPrivateKey", "SecureRandom",
            "GetInstance", "UnsafeIntentLaunch", "UnprotectedSMSBroadcastReceiver", "UseCheckPermission"
        )
    }
}

kotlin {
    compilerOptions { jvmTarget.set(JvmTarget.JVM_17) }
}

// O SDK do Firebase e gerado a partir do pacote oficial do npm e nao fica no Git.
// Gere antes de compilar, na raiz do projeto: npm ci && npm run build:web
val checkFirebaseSdk = tasks.register("checkFirebaseSdk") {
    val sdk = file("src/main/assets/firebase-sdk.js")
    doLast {
        if (!sdk.exists()) {
            throw GradleException("Falta app/src/main/assets/firebase-sdk.js. Rode na raiz do projeto: npm ci && npm run build:web")
        }
    }
}
tasks.named("preBuild") { dependsOn(checkFirebaseSdk) }

// As regras do Firestore (firestore.rules, na raiz) vao para os assets, para o assistente do app
// copiar e a pessoa publicar no proprio projeto. Assim ha uma unica fonte das regras.
abstract class CopyFirestoreRules : DefaultTask() {
    @get:InputFile
    abstract val rules: RegularFileProperty

    @get:OutputDirectory
    abstract val outputDir: DirectoryProperty

    @TaskAction
    fun copy() {
        val out = outputDir.get().asFile
        out.mkdirs()
        rules.get().asFile.copyTo(File(out, "firestore.rules"), overwrite = true)
    }
}
val copyFirestoreRules = tasks.register<CopyFirestoreRules>("copyFirestoreRules") {
    rules.set(rootProject.layout.projectDirectory.file("firestore.rules"))
}
androidComponents {
    onVariants { variant ->
        variant.sources.assets?.addGeneratedSourceDirectory(copyFirestoreRules, CopyFirestoreRules::outputDir)
    }
}

dependencies {
    implementation("androidx.webkit:webkit:1.12.1")

    // Versoes corrigidas das bibliotecas do lint (lista no build.gradle.kts da raiz); nao entram no APK.
    constraints {
        (rootProject.extra["buildToolFixes"] as List<*>).forEach { add("androidLintTool", it!!) }
    }
}

// Versoes exatas de todas as dependencias (inclusive transitivas) ficam em gradle.lockfile; o build
// falha se alguma resolver diferente. Para atualizar: gradle buildEnvironment :app:dependencies --write-locks
dependencyLocking {
    lockAllConfigurations()
}
