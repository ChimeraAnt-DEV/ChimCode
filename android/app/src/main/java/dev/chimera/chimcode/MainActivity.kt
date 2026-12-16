package dev.chimera.chimcode

import android.annotation.SuppressLint
import android.app.AlertDialog
import android.content.SharedPreferences
import android.graphics.Color
import android.graphics.drawable.ColorDrawable
import android.os.Build
import android.os.Bundle
import android.speech.tts.TextToSpeech
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.WebViewCompat
import java.util.Locale

/**
 * ChimCode Android shell.
 *
 * The whole web app is bundled in the APK, so the app works immediately with
 * no server and no internet. Mochi's voice is bridged to the native Android
 * TextToSpeech engine, because the WebView speechSynthesis API is unreliable.
 *
 * An advanced option lets the user point at a remote ChimCode server instead.
 */
class MainActivity : AppCompatActivity(), TextToSpeech.OnInitListener {

    private lateinit var webView: WebView
    private lateinit var progress: ProgressBar
    private lateinit var prefs: SharedPreferences
    private var tts: TextToSpeech? = null
    private var ttsReady = false
    private var insetCss: String = ""

    private val bundledUrl = "file:///android_asset/www/index.html"

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        prefs = getSharedPreferences("chimcode", MODE_PRIVATE)
        setContentView(R.layout.activity_main)

        // Draw behind the system bars so the glass UI reaches the edges, then
        // feed the real inset sizes into CSS. This is what makes the layout
        // correct on phones with cutouts and on tablets with gesture bars.
        WindowCompat.setDecorFitsSystemWindows(window, false)
        window.statusBarColor = Color.TRANSPARENT
        window.navigationBarColor = Color.TRANSPARENT
        window.setBackgroundDrawable(ColorDrawable(Color.BLACK))
        val controller = WindowCompat.getInsetsController(window, window.decorView)
        controller.isAppearanceLightStatusBars = false
        controller.isAppearanceLightNavigationBars = false

        webView = findViewById(R.id.webview)
        progress = findViewById(R.id.progress)

        tts = TextToSpeech(this, this)
        configureWebView()
        applyInsets()

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) {
                    webView.goBack()
                } else {
                    isEnabled = false
                    onBackPressedDispatcher.onBackPressed()
                }
            }
        })

        findViewById<android.widget.Button>(R.id.menu_button).setOnClickListener {
            showServerMenu()
        }

        // Always start from the bundled app. No setup, no server, no waiting.
        load(bundledUrl)
    }

    private fun applyInsets() {
        ViewCompat.setOnApplyWindowInsetsListener(window.decorView) { _, insets ->
            val bars = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
            )
            val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
            val bottom = maxOf(bars.bottom, ime.bottom)
            insetCss = "document.documentElement.style.setProperty('--safe-top','${bars.top}px');" +
                "document.documentElement.style.setProperty('--safe-bottom','${bottom}px');" +
                "document.documentElement.style.setProperty('--safe-left','${bars.left}px');" +
                "document.documentElement.style.setProperty('--safe-right','${bars.right}px');"
            webView.evaluateJavascript(insetCss, null)
            insets
        }
        ViewCompat.requestApplyInsets(window.decorView)
    }

    // ------------------------------------------------------------ webview
    @SuppressLint("SetJavaScriptEnabled")
    private fun configureWebView() {
        val settings: WebSettings = webView.settings
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.databaseEnabled = true
        settings.mediaPlaybackRequiresUserGesture = false
        settings.loadWithOverviewMode = true
        settings.useWideViewPort = true
        settings.cacheMode = WebSettings.LOAD_DEFAULT
        settings.mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
        // Let the bundled page call out to a configured server if one is set.
        settings.allowFileAccess = true
        settings.allowUniversalAccessFromFileURLs = true
        settings.allowFileAccessFromFileURLs = true
        settings.allowContentAccess = false
        settings.setSupportZoom(false)
        settings.builtInZoomControls = false
        settings.displayZoomControls = false
        settings.javaScriptCanOpenWindowsAutomatically = false
        settings.setSupportMultipleWindows(false)
        webView.setBackgroundColor(Color.BLACK)
        webView.overScrollMode = View.OVER_SCROLL_NEVER
        // The emulator's SwiftShader path is unstable with hardware WebView
        // layers. Real devices keep hardware rendering.
        if (Build.FINGERPRINT.contains("generic") || Build.FINGERPRINT.contains("emulator")) {
            webView.setLayerType(View.LAYER_TYPE_SOFTWARE, null)
        }
        if (BuildConfig.DEBUG) {
            WebView.setWebContentsDebuggingEnabled(true)
        }

        val lowPower = Build.FINGERPRINT.contains("generic") || Build.FINGERPRINT.contains("emulator")
        val savedServer = (prefs.getString("server_url", "") ?: "").replace("'", "\\'")
        val bootScript = "window.CHIMCODE_LOW_POWER = " + lowPower + ";" +
            "window.CHIMCODE_REDUCED_MOTION = " + lowPower + ";" +
            (if (savedServer.isBlank()) "" else "window.CHIMCODE_SERVER = '" + savedServer + "';")
        try {
            WebViewCompat.addDocumentStartJavaScript(webView, bootScript, setOf("*"))
        } catch (e: Exception) {
            // Older WebView providers fall back to the onPageFinished shim.
        }

        webView.addJavascriptInterface(ChimVoiceBridge(), "ChimVoice")
        webView.webChromeClient = WebChromeClient()
        webView.webViewClient = object : WebViewClient() {
            override fun onPageFinished(view: WebView, url: String) {
                progress.visibility = View.GONE
                injectNativeVoice()
                if (insetCss.isNotEmpty()) webView.evaluateJavascript(insetCss, null)
            }

            override fun shouldOverrideUrlLoading(
                view: WebView,
                request: WebResourceRequest
            ): Boolean = false

            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                // A renderer crash should never take the whole app down.
                // Recreate the activity and reload the bundled app.
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    view.postDelayed({ recreate() }, 350)
                }
                return true
            }
        }
    }

    private fun load(url: String) {
        progress.visibility = View.VISIBLE
        webView.loadUrl(url)
    }

    /**
     * Install the native voice shim and honour any saved server override so
     * the page boots against the right backend.
     */
    private fun injectNativeVoice() {
        val server = prefs.getString("server_url", "") ?: ""
        val lowPower = Build.FINGERPRINT.contains("generic") || Build.FINGERPRINT.contains("emulator")
        val js = """
            (function(){
              if (!window.__chimNativeVoice) {
                window.__chimNativeVoice = true;
                window.mochiVoice = {
                  enabled: true,
                  speak: function(text){
                    if (!this.enabled) return;
                    try { window.ChimVoice.speak(String(text)); } catch(e){}
                  },
                  stop: function(){ try { window.ChimVoice.stop(); } catch(e){} }
                };
              }
              var server = ${if (server.isBlank()) "null" else "'" + server + "'"};
              window.CHIMCODE_LOW_POWER = $lowPower;
              window.CHIMCODE_REDUCED_MOTION = $lowPower;
              if (window.ChimAPI) { window.ChimAPI.setServer(server); }
            })();
        """.trimIndent()
        webView.evaluateJavascript(js, null)
    }

    inner class ChimVoiceBridge {
        @JavascriptInterface
        fun speak(text: String) {
            runOnUiThread {
                if (ttsReady) {
                    tts?.setPitch(1.35f)
                    tts?.setSpeechRate(1.02f)
                    tts?.speak(text, TextToSpeech.QUEUE_FLUSH, null, "chimcode")
                }
            }
        }

        @JavascriptInterface
        fun stop() {
            runOnUiThread { tts?.stop() }
        }
    }

    // ------------------------------------------------------------ server menu
    private fun showServerMenu() {
        val view = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(48, 32, 48, 8)
        }
        val info = TextView(this).apply {
            text = "ChimCode already works offline with no server.\n\n" +
                "Optionally connect to a ChimCode server on your network to use a shared account:"
            textSize = 14f
        }
        val input = EditText(this).apply {
            hint = "http://192.168.1.10:12000"
            setText(prefs.getString("server_url", ""))
        }
        view.addView(info)
        view.addView(input)

        AlertDialog.Builder(this)
            .setTitle("Advanced: server connection")
            .setView(view)
            .setPositiveButton("Use server") { _, _ ->
                val value = input.text.toString().trim().trimEnd('/')
                prefs.edit().putString("server_url", value).apply()
                restartBundled()
            }
            .setNeutralButton("Use offline only") { _, _ ->
                prefs.edit().putString("server_url", "").apply()
                restartBundled()
            }
            .setNegativeButton("Cancel", null)
            .show()
    }

    private fun restartBundled() {
        webView.clearCache(false)
        load(bundledUrl)
    }

    // ------------------------------------------------------------ tts
    override fun onInit(status: Int) {
        if (status == TextToSpeech.SUCCESS) {
            val result = tts?.setLanguage(Locale.US)
            ttsReady = result != TextToSpeech.LANG_MISSING_DATA &&
                result != TextToSpeech.LANG_NOT_SUPPORTED
        }
    }

    override fun onDestroy() {
        tts?.stop()
        tts?.shutdown()
        super.onDestroy()
    }
}
