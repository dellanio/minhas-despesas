// Trava as versoes do classpath dos plugins (AGP, Kotlin e transitivas) em buildscript-gradle.lockfile.
buildscript {
    configurations.classpath { resolutionStrategy.activateDependencyLocking() }

    // Bibliotecas que o AGP e o lint puxam com vulnerabilidades conhecidas: sobe cada uma para a primeira
    // versao corrigida. So afeta as ferramentas de build (nada disso entra no APK); a lista tambem vale
    // para o classpath do lint em app/build.gradle.kts. Revise ao atualizar o AGP.
    val buildToolFixes = listOf(
        "org.bouncycastle:bcprov-jdk18on:1.87",
        "org.bouncycastle:bcpkix-jdk18on:1.85",
        "org.bouncycastle:bcutil-jdk18on:1.85",
        "com.google.guava:guava:33.7.2-jre",
        "org.apache.commons:commons-lang3:3.18.0",
        "org.apache.httpcomponents:httpclient:4.5.14",
        "org.bitbucket.b_c:jose4j:0.9.6",
        "org.jdom:jdom2:2.0.6.1",
    )
    extra.set("buildToolFixes", buildToolFixes)
    dependencies {
        constraints {
            buildToolFixes.forEach { classpath(it) }
        }
    }
}

// O AGP 9 ja compila Kotlin sozinho (Kotlin embutido); o plugin do Kotlin fica so no classpath,
// sem ser aplicado, para fixar a versao do compilador acima da que o AGP traz por padrao.
plugins {
    id("com.android.application") version "9.5.3" apply false
    id("org.jetbrains.kotlin.android") version "2.5.0" apply false
}
