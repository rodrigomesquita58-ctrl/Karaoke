package br.com.vmalab.karaoke;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.TextView;
import android.widget.Toast;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Abre a tela da TV do karaokê em tela cheia. Toda a lógica fica na página; aqui só o que o navegador não faz sozinho. */
public class MainActivity extends Activity {
    /** A página usa recursos que só existem a partir do Chrome 85. */
    private static final int NAVEGADOR_MINIMO = 85;
    private static final long NOVA_TENTATIVA = 5000, PRAZO_SAIR = 2500;

    private final Handler relogio = new Handler(Looper.getMainLooper());
    private FrameLayout tela;
    private WebView pagina;
    private TextView aviso;
    private View telaCheia;
    private WebChromeClient.CustomViewCallback fecharTelaCheia;
    private PermissionRequest pedidoDeMicrofone;
    private Uri endereco;
    private boolean falhou;
    private long ultimoVoltar;

    @Override
    protected void onCreate(Bundle estado) {
        super.onCreate(estado);
        // a TV não pode apagar no meio da festa
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        String local = BuildConfig.DEBUG ? getIntent().getStringExtra("endereco") : null;
        endereco = Uri.parse(local != null ? local : BuildConfig.ENDERECO);

        tela = new FrameLayout(this);
        aviso = new TextView(this);
        aviso.setTextSize(24);
        aviso.setTextColor(Color.WHITE);
        aviso.setBackgroundColor(getColorDoFundo());
        aviso.setGravity(Gravity.CENTER);
        setContentView(tela);
        montar();
    }

    @SuppressWarnings("deprecation")
    private int getColorDoFundo() { return getResources().getColor(R.color.fundo); }

    @SuppressLint("SetJavaScriptEnabled")
    private void montar() {
        tela.removeAllViews();
        try {
            pagina = new WebView(this);
        } catch (RuntimeException semNavegador) {
            pagina = null;
            tela.addView(aviso);
            avisar(R.string.antigo);
            return;
        }
        tela.addView(pagina);
        tela.addView(aviso);
        pagina.setBackgroundColor(getColorDoFundo());
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG);
        WebSettings s = pagina.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        if (versaoDoNavegador(s.getUserAgentString()) < NAVEGADOR_MINIMO) {
            avisar(R.string.antigo);
            return;
        }
        pagina.setWebViewClient(new Paginas());
        pagina.setWebChromeClient(new Navegador());
        avisar(R.string.abrindo);
        abrir();
    }

    static int versaoDoNavegador(String agente) {
        Matcher m = Pattern.compile("Chrome/(\\d+)").matcher(agente);
        return m.find() ? Integer.parseInt(m.group(1)) : 0;
    }

    private void avisar(int texto) {
        aviso.setText(texto);
        aviso.setVisibility(View.VISIBLE);
    }

    private void abrir() {
        falhou = false;
        pagina.loadUrl(endereco.toString());
    }

    private void semConexao() {
        falhou = true;
        avisar(R.string.sem_conexao);
        relogio.removeCallbacksAndMessages(null);
        relogio.postDelayed(this::abrir, NOVA_TENTATIVA);
    }

    /** Só a página do karaokê, no mesmo endereço e com a mesma segurança. */
    private boolean daCasa(Uri u) {
        return u != null && endereco.getScheme().equals(u.getScheme()) && endereco.getAuthority().equals(u.getAuthority());
    }

    private class Paginas extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            // o player do YouTube vive num quadro dentro da página; a página em si não sai do karaokê
            return r.isForMainFrame() && !daCasa(r.getUrl());
        }

        @Override
        public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
            if (r.isForMainFrame()) semConexao();
        }

        @Override
        public void onReceivedHttpError(WebView v, WebResourceRequest r, WebResourceResponse resposta) {
            if (r.isForMainFrame()) semConexao();
        }

        @Override
        public void onPageFinished(WebView v, String url) {
            if (falhou) return;
            aviso.setVisibility(View.GONE);
            v.requestFocus();
        }

        @Override
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            // faltou memória na TV: monta de novo. A página guarda a fila e retoma a música
            tela.removeAllViews();
            v.destroy();
            telaCheia = null;
            montar();
            return true;
        }
    }

    private class Navegador extends WebChromeClient {
        @Override
        public void onPermissionRequest(PermissionRequest p) {
            String[] pedidos = p.getResources();
            boolean soMicrofone = pedidos.length == 1 && PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(pedidos[0]);
            if (!soMicrofone || !daCasa(p.getOrigin())) { p.deny(); return; }
            if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) { p.grant(pedidos); return; }
            pedidoDeMicrofone = p;
            requestPermissions(new String[] {Manifest.permission.RECORD_AUDIO}, 1);
        }

        @Override
        public void onPermissionRequestCanceled(PermissionRequest p) { pedidoDeMicrofone = null; }

        @Override
        public void onShowCustomView(View v, CustomViewCallback fechar) {
            if (telaCheia != null) { fechar.onCustomViewHidden(); return; }
            telaCheia = v;
            fecharTelaCheia = fechar;
            tela.addView(v);
            v.requestFocus();
        }

        @Override
        public void onHideCustomView() {
            if (telaCheia == null) return;
            tela.removeView(telaCheia);
            telaCheia = null;
            fecharTelaCheia.onCustomViewHidden();
            pagina.requestFocus();
        }
    }

    @Override
    public void onRequestPermissionsResult(int codigo, String[] nomes, int[] respostas) {
        super.onRequestPermissionsResult(codigo, nomes, respostas);
        PermissionRequest p = pedidoDeMicrofone;
        pedidoDeMicrofone = null;
        if (p == null) return;
        if (respostas.length > 0 && respostas[0] == PackageManager.PERMISSION_GRANTED) p.grant(p.getResources()); else p.deny();
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        if (e.getKeyCode() != KeyEvent.KEYCODE_BACK) return super.dispatchKeyEvent(e);
        if (e.getAction() == KeyEvent.ACTION_UP && !e.isCanceled()) voltar();
        return true;
    }

    /** Primeiro a página fecha o que estiver aberto nela; se não havia nada, dois toques saem do app. */
    private void voltar() {
        if (telaCheia != null) { fecharTelaCheia.onCustomViewHidden(); return; }
        if (pagina == null || aviso.getVisibility() == View.VISIBLE) { finish(); return; }
        pagina.evaluateJavascript("typeof voltar==='function'&&voltar()", fechouAlgo -> {
            if ("true".equals(fechouAlgo)) return;
            long agora = SystemClock.elapsedRealtime();
            if (ultimoVoltar > 0 && agora - ultimoVoltar < PRAZO_SAIR) { finish(); return; }
            ultimoVoltar = agora;
            Toast.makeText(this, R.string.sair, Toast.LENGTH_SHORT).show();
        });
    }

    @Override
    protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); }

    @Override
    protected void onPause() { super.onPause(); if (pagina != null) pagina.onPause(); }

    @Override
    protected void onResume() { super.onResume(); if (pagina != null) pagina.onResume(); }

    @Override
    protected void onDestroy() {
        relogio.removeCallbacksAndMessages(null);
        if (pagina != null) { tela.removeAllViews(); pagina.destroy(); }
        super.onDestroy();
    }
}
