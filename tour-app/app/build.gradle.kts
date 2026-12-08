plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "io.github.m7mdloverrr.tour"
    compileSdk = 37
    defaultConfig {
        applicationId = "io.github.m7mdloverrr.tour"
        minSdk = 26
        targetSdk = 36
        versionCode = 5
        versionName = "2.1.1"
    }
    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("debug")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    sourceSets["main"].assets.srcDir(file("build/webassets"))
}

val copyWeb = tasks.register<Copy>("copyWeb") {
    from(rootProject.file("../tour")) { exclude("sw.js", "manifest.webmanifest") }
    into(layout.buildDirectory.dir("webassets/www"))
}
tasks.named("preBuild") { dependsOn(copyWeb) }

kotlin { compilerOptions { jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17) } }

dependencies {
    implementation("androidx.webkit:webkit:1.14.0")
    implementation("androidx.core:core:1.19.1")
}
