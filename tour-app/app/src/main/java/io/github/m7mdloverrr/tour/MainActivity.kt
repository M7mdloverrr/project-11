package io.github.m7mdloverrr.tour

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator
import android.provider.MediaStore
import android.provider.OpenableColumns
import android.util.Base64
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.core.content.FileProvider
import androidx.webkit.WebViewAssetLoader
import org.json.JSONObject
import java.io.File

class MainActivity : Activity(), LocationListener {
    private lateinit var web: WebView
    private val lm by lazy { getSystemService(Context.LOCATION_SERVICE) as LocationManager }
    private var wantLocation = false
    private var pendingImport: Pair<String, String>? = null
    private var fileCallback: ValueCallback<Array<Uri>>? = null
    private var cameraUri: Uri? = null
    private var pageReady = false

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
        web.settings.userAgentString = web.settings.userAgentString + " TourNavigator/2.0"
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                loader.shouldInterceptRequest(request.url)
            override fun onPageFinished(view: WebView, url: String) { pageReady = true }
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(view: WebView, cb: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
                fileCallback?.onReceiveValue(null)
                fileCallback = cb
                val images = params.acceptTypes.isNotEmpty() && params.acceptTypes.all { it.startsWith("image") }
                val pick = Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType(if (images) "image/*" else "*/*")
                if (images) pick.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                val chooser = Intent.createChooser(pick, if (images) "Add photo" else "Choose file")
                cameraUri = null
                if (images) {
                    try {
                        val dir = File(cacheDir, "camera").apply { mkdirs() }
                        val f = File(dir, "photo_${System.currentTimeMillis()}.jpg")
                        val u = FileProvider.getUriForFile(this@MainActivity, "$packageName.files", f)
                        cameraUri = u
                        val cam = Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, u)
                            .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION)
                        cam.clipData = ClipData.newRawUri("", u)
                        chooser.putExtra(Intent.EXTRA_INITIAL_INTENTS, arrayOf(cam))
                    } catch (e: Exception) { cameraUri = null }
                }
                return try { startActivityForResult(chooser, 2); true } catch (e: Exception) { fileCallback = null; false }
            }
        }
        web.addJavascriptInterface(Bridge(), "Android")
        val root = FrameLayout(this)
        root.setBackgroundColor(Color.parseColor("#1565C0"))
        root.addView(web)
        root.setOnApplyWindowInsetsListener { v, insets ->
            if (Build.VERSION.SDK_INT >= 30) {
                val b = insets.getInsets(android.view.WindowInsets.Type.systemBars() or android.view.WindowInsets.Type.ime())
                v.setPadding(b.left, b.top, b.right, b.bottom)
            } else {
                @Suppress("DEPRECATION")
                v.setPadding(insets.systemWindowInsetLeft, insets.systemWindowInsetTop, insets.systemWindowInsetRight, insets.systemWindowInsetBottom)
            }
            insets
        }
        setContentView(root)
        readIntent(intent)
        web.loadUrl("https://appassets.androidplatform.net/assets/www/index.html")
        if (Build.VERSION.SDK_INT >= 33) {
            onBackInvokedDispatcher.registerOnBackInvokedCallback(android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT) { handleBack() }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        readIntent(intent)
        if (pageReady) pendingImport?.let { pendingImport = null; deliver(it) }
    }

    private fun readIntent(i: Intent?) {
        val uri: Uri? = when (i?.action) {
            Intent.ACTION_VIEW -> i.data
            Intent.ACTION_SEND -> if (Build.VERSION.SDK_INT >= 33) i.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java) else @Suppress("DEPRECATION") i.getParcelableExtra(Intent.EXTRA_STREAM)
            else -> null
        }
        if (uri != null) {
            readUri(uri)?.let { pendingImport = Pair(nameOf(uri), Base64.encodeToString(it, Base64.NO_WRAP)) }
        } else if (i?.action == Intent.ACTION_SEND) {
            i.getStringExtra(Intent.EXTRA_TEXT)?.let { pendingImport = Pair("Shared text", Base64.encodeToString(it.toByteArray(), Base64.NO_WRAP)) }
        }
    }

    private fun nameOf(uri: Uri): String = try {
        contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
            if (c.moveToFirst()) c.getString(0) else null
        } ?: (uri.lastPathSegment ?: "file")
    } catch (e: Exception) { uri.lastPathSegment ?: "file" }

    private fun readUri(uri: Uri): ByteArray? = try {
        contentResolver.openInputStream(uri)?.use { it.readBytes() }
    } catch (e: Exception) { null }

    private fun deliver(p: Pair<String, String>) {
        web.evaluateJavascript("window.importB64 && importB64(" + JSONObject.quote(p.second) + "," + JSONObject.quote(p.first) + ")", null)
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        if (requestCode != 2) return
        val cb = fileCallback ?: return
        fileCallback = null
        if (resultCode != RESULT_OK) { cb.onReceiveValue(null); return }
        val list = mutableListOf<Uri>()
        data?.clipData?.let { c -> for (k in 0 until c.itemCount) c.getItemAt(k).uri?.let { list.add(it) } }
        if (list.isEmpty()) data?.data?.let { list.add(it) }
        if (list.isEmpty()) cameraUri?.let { u -> if ((readUri(u)?.size ?: 0) > 0) list.add(u) }
        cb.onReceiveValue(if (list.isEmpty()) null else list.toTypedArray())
    }

    private fun handleBack() {
        web.evaluateJavascript("window.onBack ? onBack() : false") { r ->
            if (r != "true") finish()
        }
    }

    inner class Bridge {
        @JavascriptInterface
        fun takeImport(): String {
            val p = pendingImport ?: return ""
            pendingImport = null
            return JSONObject().put("name", p.first).put("b64", p.second).toString()
        }

        @JavascriptInterface
        fun shareFile(name: String, mime: String, b64: String) = runOnUiThread {
            try {
                val dir = File(cacheDir, "share").apply { mkdirs() }
                val f = File(dir, name.replace(Regex("[^A-Za-z0-9._ -]"), "_"))
                f.writeBytes(Base64.decode(b64, Base64.DEFAULT))
                val u = FileProvider.getUriForFile(this@MainActivity, "$packageName.files", f)
                val s = Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM, u)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                startActivity(Intent.createChooser(s, "Share"))
            } catch (e: Exception) {
                web.evaluateJavascript("window.toast && toast('Could not share: ' + " + JSONObject.quote(e.message ?: "") + ")", null)
            }
        }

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
