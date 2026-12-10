// Trava as versoes do classpath dos plugins (AGP, Kotlin e transitivas) em buildscript-gradle.lockfile.
buildscript {
    configurations.classpath { resolutionStrategy.activateDependencyLocking() }
}

plugins {
    id("com.android.application") version "9.5.3" apply false
    id("org.jetbrains.kotlin.android") version "1.9.24" apply false
}
