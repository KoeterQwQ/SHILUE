package com.shilue.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ContentResolver;
import android.content.Context;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.provider.DocumentsContract.Document;

import org.json.JSONArray;
import org.json.JSONException;

import java.io.IOException;
import java.io.InputStream;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.BiConsumer;

/** Ephemeral access to a single file selection. No persistent grants or paths. */
final class ImportSources {
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private volatile int generation;
    private volatile String batch = "";
    private final Map<Integer, Uri> selection = new LinkedHashMap<>();

    void clear() {
        generation++;
        selection.clear();
        batch = "";
    }

    void remember(Context context, Uri[] uris) {
        clear();
        if (uris == null) return;
        for (int i = 0; i < uris.length; i++) {
            Uri uri = uris[i];
            if (uri == null || !"content".equals(uri.getScheme())) continue;
            // Never delete cloud items or try to reconstruct a read-only photo picker URI.
            String authority = uri.getAuthority();
            if (!"com.android.providers.media.documents".equals(authority)
                    && !"com.android.externalstorage.documents".equals(authority)
                    && !"com.android.providers.downloads.documents".equals(authority)) continue;
            if (DocumentsContract.isDocumentUri(context, uri)) selection.put(i, uri);
        }
        if (!selection.isEmpty()) batch = String.valueOf(generation);
    }

    String batch() {
        return batch;
    }

    // UI thread. Consume the selection before opening the confirmation to prevent replays.
    void finish(Activity activity, String id, String saved, BiConsumer<Integer, Integer> result) {
        if (batch.isEmpty() || !batch.equals(id)) {
            if (saved != null && !saved.isEmpty() && id != null && id.matches("[0-9]{1,9}")) {
                result.accept(Integer.parseInt(id), 0);
            }
            return;
        }
        int token = generation;
        Map<Integer, Uri> picked = new LinkedHashMap<>(selection);
        batch = "";
        selection.clear();
        if (saved == null || saved.isEmpty()) return;
        Map<Uri, String> targets = new LinkedHashMap<>();
        try {
            JSONArray entries = new JSONArray(saved);
            if (entries.length() > 100) throw new JSONException("Too many entries");
            for (int i = 0; i < entries.length(); i++) {
                JSONArray item = entries.getJSONArray(i);
                Uri uri = picked.get(item.getInt(0));
                String hash = item.getString(1);
                if (uri != null && hash.matches("[0-9a-f]{64}")) targets.put(uri, hash);
            }
        } catch (JSONException invalid) {
            result.accept(token, 0);
            return;
        }
        if (targets.isEmpty()) {
            result.accept(token, 0);
            return;
        }
        new AlertDialog.Builder(activity)
                .setTitle("删除相册中的 " + targets.size() + " 张原图？")
                .setMessage("拾略已保存独立副本。将逐张核对原图，只删除内容一致且可删除的本地文件。删除可能无法撤销，卸载拾略也会清除应用内副本。")
                .setNegativeButton("保留原图", (dialog, which) -> result.accept(token, -1))
                .setOnCancelListener(dialog -> result.accept(token, -1))
                .setPositiveButton("确认删除", (dialog, which) -> {
                    if (generation != token) return;
                    worker.execute(() -> {
                        int deleted = 0;
                        ContentResolver resolver = activity.getContentResolver();
                        for (Map.Entry<Uri, String> entry : targets.entrySet()) {
                            if (generation != token) break;
                            if (deleteVerified(resolver, entry.getKey(), entry.getValue(), token)) deleted++;
                        }
                        int total = deleted;
                        activity.runOnUiThread(() -> {
                            if (generation == token) result.accept(token, total);
                        });
                    });
                }).show();
    }

    private boolean deleteVerified(ContentResolver resolver, Uri uri, String hash, int token) {
        try {
            String type = resolver.getType(uri);
            if (type == null || !type.startsWith("image/")) return false;
            try (Cursor cursor = resolver.query(uri, new String[]{Document.COLUMN_FLAGS}, null, null, null)) {
                if (cursor == null || !cursor.moveToFirst()
                        || (cursor.getInt(0) & Document.FLAG_SUPPORTS_DELETE) == 0) return false;
            }
            try (InputStream input = resolver.openInputStream(uri)) {
                if (input == null || !SourceDigest.matches(input, hash)) return false;
            }
            return generation == token && DocumentsContract.deleteDocument(resolver, uri);
        } catch (IOException | RuntimeException unavailable) {
            // Read-only, removed, unsupported or expired grants are never retried by path.
            return false;
        }
    }

    void close() {
        clear();
        worker.shutdownNow();
    }
}
