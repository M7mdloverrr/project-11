package io.github.m7mdloverrr.tour

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.Bundle
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.webkit.WebViewAssetLoader

class MainActivity : Activity(), LocationListener {
    private lateinit var web: WebView
    private val lm by lazy { getSystemService(Context.LOCATION_SERVICE) as LocationManager }
    private var wantLocation = false

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        val loader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()
        web = WebView(this)
        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        web.settings.userAgentString = web.settings.userAgentString + " TourNavigator/1.0"
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                loader.shouldInterceptRequest(request.url)
        }
        web.webChromeClient = WebChromeClient()
        web.addJavascriptInterface(Bridge(), "Android")
        setContentView(web)
        web.loadUrl("https://appassets.androidplatform.net/assets/www/index.html")
        if (Build.VERSION.SDK_INT >= 33) {
            onBackInvokedDispatcher.registerOnBackInvokedCallback(android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT) { handleBack() }
        }
    }

    private fun handleBack() {
        web.evaluateJavascript("window.onBack ? onBack() : false") { r ->
            if (r != "true") finish()
        }
    }

    inner class Bridge {
        @JavascriptInterface
        fun vibrate(ms: Int) {
            val v = getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
            v.vibrate(VibrationEffect.createOneShot(ms.toLong(), VibrationEffect.DEFAULT_AMPLITUDE))
        }

        @JavascriptInterface
        fun startLocation() = runOnUiThread { wantLocation = true; requestLocation() }

        @JavascriptInterface
        fun stopLocation() = runOnUiThread { wantLocation = false; lm.removeUpdates(this@MainActivity) }
    }

    private fun hasPerm() = checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED

    @SuppressLint("MissingPermission")
    private fun requestLocation() {
        if (!hasPerm()) {
            requestPermissions(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION), 1)
            return
        }
        lm.removeUpdates(this)
        val providers = lm.getProviders(true)
        for (p in listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER)) {
            if (p in providers) {
                lm.requestLocationUpdates(p, 1000L, 0f, this, Looper.getMainLooper())
                lm.getLastKnownLocation(p)?.let { onLocationChanged(it) }
            }
        }
        if (providers.none { it == LocationManager.GPS_PROVIDER || it == LocationManager.NETWORK_PROVIDER }) {
            web.evaluateJavascript("window.onNativeLocationError && onNativeLocationError('Location is turned off. Please turn on GPS.')", null)
        }
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        if (hasPerm()) requestLocation()
        else web.evaluateJavascript("window.onNativeLocationError && onNativeLocationError('Location permission denied.')", null)
    }

    private var lastGps = 0L

    override fun onLocationChanged(l: Location) {
        if (l.provider == LocationManager.GPS_PROVIDER) lastGps = System.currentTimeMillis()
        else if (System.currentTimeMillis() - lastGps < 10000) return
        val h = if (l.hasBearing()) l.bearing.toString() else "null"
        val s = if (l.hasSpeed()) l.speed.toString() else "null"
        web.evaluateJavascript("window.onNativeLocation && onNativeLocation(${l.latitude},${l.longitude},${l.accuracy},$h,$s)", null)
    }

    @Deprecated("Deprecated in Java")
    override fun onProviderDisabled(provider: String) {}
    @Deprecated("Deprecated in Java")
    override fun onProviderEnabled(provider: String) { if (wantLocation) requestLocation() }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() = handleBack()

    override fun onResume() { super.onResume(); if (wantLocation) requestLocation() }

    override fun onDestroy() {
        lm.removeUpdates(this)
        web.destroy()
        super.onDestroy()
    }
}
