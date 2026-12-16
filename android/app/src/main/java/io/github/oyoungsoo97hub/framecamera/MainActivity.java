package io.github.oyoungsoo97hub.framecamera;

import android.content.res.Configuration;
import android.os.LocaleList;
import android.webkit.WebView;
import androidx.webkit.ScriptHandler;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import com.getcapacitor.BridgeActivity;
import java.util.Collections;

public class MainActivity extends BridgeActivity {
    private ScriptHandler languageScript;

    // Filter in the host so the page receives only a supported language.
    private String preference(Configuration config) {
        LocaleList list = config.getLocales();
        for (int i = 0; i < list.size(); i++) {
            String code = list.get(i).getLanguage();
            if ("ko".equals(code) || "de".equals(code) || "en".equals(code)) return code;
        }
        return "en";
    }

    private void syncLanguage(Configuration config, boolean notifyPage) {
        WebView view = findViewById(com.getcapacitor.android.R.id.webview);
        if (view == null) return;
        String script = "if(location.origin==='https://localhost' && window===top){"
            + "window.frameDeviceLanguages=['" + preference(config) + "'];"
            + "window.dispatchEvent(new Event('languagechange'));}";
        if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            if (languageScript != null) languageScript.remove();
            languageScript = WebViewCompat.addDocumentStartJavaScript(view, script, Collections.singleton("https://localhost"));
        }
        if (notifyPage) view.evaluateJavascript(script, null);
    }

    @Override protected void load() {
        syncLanguage(getResources().getConfiguration(), false);
        super.load();
    }

    @Override public void onConfigurationChanged(Configuration config) {
        super.onConfigurationChanged(config);
        syncLanguage(config, true);
    }
}
