package fr.siloto.app;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Bundle;
import android.provider.DocumentsContract;
import android.text.InputType;
import android.util.Base64;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.GeolocationPermissions;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;

import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.io.OutputStream;
import java.util.Collections;

/** Affiche Siloto, et rien d'autre. Sa seule raison d'être est de confier la clé des données à Android Keystore. */
public final class Principale extends Activity {
    private static final int CHOISIR = 1, ENREGISTRER = 2, POSITION = 3;
    private static final String ADRESSE = "adresse";

    private WebView vue;
    private String origine;
    private boolean echec;
    private ValueCallback<Uri[]> choix;
    private Reponse enAttente;
    private Uri document;
    private OutputStream sortie;
    private Runnable siPositionAccordee, siPositionRefusee;

    /** Réponse à une demande de la page. */
    private interface Reponse { void rendre(boolean ok, String valeur); }

    @Override
    protected void onCreate(Bundle etat) {
        super.onCreate(etat);
        origine = BuildConfig.ORIGINE.isEmpty() ? reglages().getString(ADRESSE, null) : BuildConfig.ORIGINE;
        if (origine == null) demanderAdresse(); else ouvrir(etat);
    }

    private SharedPreferences reglages() { return getSharedPreferences("siloto", MODE_PRIVATE); }

    /* ---- Adresse, demandée une seule fois ---- */

    private LinearLayout page(int titre) {
        int m = Math.round(24 * getResources().getDisplayMetrics().density);
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setGravity(Gravity.CENTER_VERTICAL);
        l.setPadding(m, m, m, m);
        l.setBackgroundColor(getColor(R.color.fond));
        l.addView(texte(titre, 20));
        return l;
    }

    private TextView texte(int t, int taille) {
        TextView v = new TextView(this);
        v.setText(t);
        v.setTextSize(taille);
        v.setTextColor(getColor(R.color.encre));
        v.setPadding(0, 0, 0, Math.round(12 * getResources().getDisplayMetrics().density));
        return v;
    }

    private Button bouton(int t, Runnable faire) {
        Button b = new Button(this);
        b.setText(t);
        b.setAllCaps(false);
        b.setTextColor(android.graphics.Color.WHITE);
        b.setBackgroundTintList(android.content.res.ColorStateList.valueOf(getColor(R.color.sapin)));
        b.setOnClickListener(v -> faire.run());
        return b;
    }

    private void demanderAdresse() {
        LinearLayout l = page(R.string.adresse_titre);
        l.addView(texte(R.string.adresse_aide, 16));
        EditText e = new EditText(this);
        e.setHint(R.string.adresse_exemple);
        e.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        e.setSingleLine(true);
        l.addView(e);
        l.addView(bouton(R.string.continuer, () -> {
            String o = origineDe(e.getText().toString().trim());
            if (o == null) { e.setError(getString(R.string.adresse_refusee)); return; }
            reglages().edit().putString(ADRESSE, o).apply();
            origine = o;
            ouvrir(null);
        }));
        setContentView(l);
    }

    /** « https://exemple.fr/page » devient « https://exemple.fr ». Rien d'autre que https. */
    static String origineDe(String t) {
        Uri u = Uri.parse(t.contains("://") ? t : "https://" + t);
        String h = u.getHost();
        if (h == null || h.isEmpty() || u.getUserInfo() != null) return null;
        if (!"https".equalsIgnoreCase(u.getScheme())) return null;
        return "https://" + h.toLowerCase(java.util.Locale.ROOT) + (u.getPort() == -1 ? "" : ":" + u.getPort());
    }

    private boolean chezSiloto(Uri u) { return origine.equals(origineDe(u.toString())); }

    /* ---- Siloto ---- */

    private void ouvrir(Bundle etat) {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) { setContentView(page(R.string.webview_ancienne)); return; }
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG);
        vue = new WebView(this);
        vue.setBackgroundColor(getColor(R.color.fond));
        WebSettings r = vue.getSettings();
        r.setJavaScriptEnabled(true);
        r.setDomStorageEnabled(true);
        r.setAllowFileAccess(false);
        r.setAllowContentAccess(false);
        r.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        CookieManager.getInstance().setAcceptThirdPartyCookies(vue, false);
        // Le lien n'existe que pour les pages de Siloto, à cette adresse exacte.
        WebViewCompat.addWebMessageListener(vue, "SilotoAndroid", Collections.singleton(origine), (v, message, source, principale, reponse) -> {
            if (principale) recevoir(message.getData(), reponse);
        });
        vue.setWebViewClient(new Navigation());
        vue.setWebChromeClient(new Fenetres());
        setContentView(vue, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        if (etat == null || vue.restoreState(etat) == null) vue.loadUrl(origine + "/");
    }

    private void injoignable() {
        LinearLayout l = page(R.string.injoignable);
        l.addView(bouton(R.string.reessayer, () -> { fermerVue(); ouvrir(null); }));
        if (BuildConfig.ORIGINE.isEmpty()) l.addView(bouton(R.string.changer_adresse, () -> { fermerVue(); reglages().edit().remove(ADRESSE).apply(); demanderAdresse(); }));
        setContentView(l);
    }

    private void fermerVue() {
        if (vue == null) return;
        if (vue.getParent() instanceof ViewGroup) ((ViewGroup) vue.getParent()).removeView(vue);
        vue.destroy();
        vue = null;
    }

    private final class Navigation extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest q) {
            if (chezSiloto(q.getUrl())) return false;
            // Une source citée s'ouvre dans le navigateur, jamais dans Siloto.
            if ("https".equals(q.getUrl().getScheme())) try { startActivity(new Intent(Intent.ACTION_VIEW, q.getUrl())); } catch (ActivityNotFoundException ignore) { /* aucun navigateur */ }
            return true;
        }

        @Override
        public void onPageStarted(WebView v, String url, Bitmap icone) { echec = false; }

        @Override
        public void onPageFinished(WebView v, String url) { CookieManager.getInstance().flush(); }

        @Override
        public void onReceivedError(WebView v, WebResourceRequest q, WebResourceError e) {
            if (q.isForMainFrame() && !echec) { echec = true; v.post(Principale.this::injoignable); }
        }

        @Override
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            fermerVue();
            recreate();
            return true;
        }
    }

    private final class Fenetres extends WebChromeClient {
        @Override
        public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> retour, FileChooserParams p) {
            if (choix != null) choix.onReceiveValue(null);
            choix = retour;
            // Tous les fichiers : les copies de Siloto n'ont pas toujours un type reconnu par Android.
            Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
                    .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
            try { startActivityForResult(i, CHOISIR); return true; } catch (ActivityNotFoundException e) { choix = null; return false; }
        }

        @Override
        public void onGeolocationPermissionsShowPrompt(String o, GeolocationPermissions.Callback retour) {
            boolean ici = origine.equals(origineDe(o));
            Runnable oui = () -> retour.invoke(o, true, false), non = () -> retour.invoke(o, false, false);
            if (!ici) non.run();
            else if (checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED) oui.run();
            else {
                siPositionAccordee = oui;
                siPositionRefusee = non;
                requestPermissions(new String[]{Manifest.permission.ACCESS_COARSE_LOCATION}, POSITION);
            }
        }
    }

    /* ---- Demandes de la page : la clé, et l'enregistrement d'un fichier ---- */

    private void recevoir(String texte, JavaScriptReplyProxy proxy) {
        final JSONObject d;
        final int n;
        try { d = new JSONObject(texte == null ? "" : texte); n = d.getInt("n"); } catch (JSONException e) { return; }
        Reponse r = (ok, valeur) -> {
            try { proxy.postMessage(new JSONObject().put("n", n).put("ok", ok).put("valeur", valeur).toString()); } catch (JSONException ignore) { /* impossible ici */ }
        };
        try {
            switch (d.optString("action")) {
                case "sceller":
                    // La clé est confiée juste après la connexion : la session s'écrit en même temps, avant toute fermeture.
                    CookieManager.getInstance().flush();
                    r.rendre(true, Coffre.sceller(d.getString("donnees")));
                    break;
                case "ouvrir": r.rendre(true, Coffre.ouvrir(d.getString("donnees"))); break;
                case "oublier": Coffre.oublier(); r.rendre(true, null); break;
                case "enregistrer": enregistrer(d.getString("nom"), d.getString("type"), r); break;
                case "morceau": morceau(d, r); break;
                default: r.rendre(false, null);
            }
        } catch (Exception e) {
            r.rendre(false, null);
        }
    }

    private void enregistrer(String nom, String type, Reponse r) {
        abandonner();
        enAttente = r;
        startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType(type.isEmpty() ? "application/octet-stream" : type).putExtra(Intent.EXTRA_TITLE, nom), ENREGISTRER);
    }

    private void morceau(JSONObject d, Reponse r) throws IOException, JSONException {
        if (sortie == null) { r.rendre(false, null); return; }
        try {
            if (d.has("fin")) { sortie.close(); sortie = null; document = null; } else sortie.write(Base64.decode(d.getString("donnees"), Base64.NO_WRAP));
            r.rendre(true, null);
        } catch (IOException e) {
            abandonner();
            throw e;
        }
    }

    /** Un fichier incomplet ne doit pas passer pour une copie. */
    private void abandonner() {
        if (sortie != null) try { sortie.close(); } catch (IOException ignore) { /* déjà fermé */ }
        if (document != null) try { DocumentsContract.deleteDocument(getContentResolver(), document); } catch (Exception ignore) { /* l'emplacement ne le permet pas */ }
        sortie = null;
        document = null;
    }

    @Override
    protected void onActivityResult(int demande, int resultat, Intent i) {
        super.onActivityResult(demande, resultat, i);
        if (demande == CHOISIR && choix != null) {
            Uri[] u = null;
            if (resultat == RESULT_OK && i != null) {
                if (i.getClipData() != null) {
                    u = new Uri[i.getClipData().getItemCount()];
                    for (int k = 0; k < u.length; k++) u[k] = i.getClipData().getItemAt(k).getUri();
                } else if (i.getData() != null) u = new Uri[]{i.getData()};
            }
            choix.onReceiveValue(u);
            choix = null;
        }
        if (demande == ENREGISTRER && enAttente != null) {
            boolean ok = false;
            if (resultat == RESULT_OK && i != null && i.getData() != null) try {
                document = i.getData();
                sortie = getContentResolver().openOutputStream(document, "wt");
                ok = sortie != null;
            } catch (IOException | SecurityException e) { abandonner(); }
            enAttente.rendre(ok, null);
            enAttente = null;
        }
    }

    @Override
    public void onRequestPermissionsResult(int demande, String[] permissions, int[] resultats) {
        super.onRequestPermissionsResult(demande, permissions, resultats);
        if (demande != POSITION || siPositionAccordee == null) return;
        (resultats.length > 0 && resultats[0] == PackageManager.PERMISSION_GRANTED ? siPositionAccordee : siPositionRefusee).run();
        siPositionAccordee = siPositionRefusee = null;
    }

    /* ---- Vie de l'application ---- */

    @Override
    protected void onPause() {
        super.onPause();
        // Android n'écrit les cookies que de temps en temps : la session prolongée ne doit pas se perdre à la fermeture.
        CookieManager.getInstance().flush();
    }

    @Override
    protected void onSaveInstanceState(Bundle b) {
        super.onSaveInstanceState(b);
        if (vue != null) vue.saveState(b);
    }

    @Override
    protected void onDestroy() {
        abandonner();
        fermerVue();
        super.onDestroy();
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        if (vue != null && vue.getVisibility() == View.VISIBLE && vue.getParent() != null && vue.canGoBack()) vue.goBack(); else super.onBackPressed();
    }
}
