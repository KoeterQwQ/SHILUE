package com.shilue.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ContentResolver;
import android.os.Build;
import android.provider.MediaStore;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.provider.DocumentsContract.Document;

import androidx.activity.ComponentActivity;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.contract.ActivityResultContracts;

import org.json.JSONArray;
import org.json.JSONException;

import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.BiConsumer;
import java.util.function.Consumer;

/** Ephemeral access to a single file selection. No persistent grants or paths. */
final class ImportSources {
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private volatile int generation;
    private volatile String batch = "";
    private final Map<Integer, Uri> selection = new LinkedHashMap<>();

    private ActivityResultLauncher<IntentSenderRequest> deleteMedia;
    private Consumer<Boolean> onDelete;

    void register(ComponentActivity activity) {
        deleteMedia = activity.registerForActivityResult(
                new ActivityResultContracts.StartIntentSenderForResult(), reply -> {
                    Consumer<Boolean> callback = onDelete;
                    onDelete = null;
                    if (callback != null) callback.accept(reply.getResultCode() == Activity.RESULT_OK);
                });
    }

    void clear() {
        generation++;
        selection.clear();
        batch = "";
        onDelete = null;
    }

    // Keep the original indexes. Never infer a media ID from a picker URI or filename.
    void remember(Uri[] uris) {
        clear();
        if (uris == null) return;
        for (int i = 0; i < uris.length; i++) {
            Uri uri = uris[i];
            if (uri != null && (isMediaItem(uri) || isLocalDocument(uri))) selection.put(i, uri);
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
        Consumer<Integer> done = count -> {
            if (generation == token && !activity.isFinishing() && !activity.isDestroyed()) result.accept(token, count);
        };
        prepare(activity, token, targets, done);
    }

    private void prepare(Activity activity, int token, Map<Uri, String> targets, Consumer<Integer> done) {
        worker.execute(() -> {
            ContentResolver resolver = activity.getContentResolver();
            Map<Uri, String> documents = new LinkedHashMap<>();
            List<Uri> media = new ArrayList<>();
            for (Map.Entry<Uri, String> entry : targets.entrySet()) {
                if (generation != token) return;
                Uri uri = entry.getKey();
                try {
                    String type = resolver.getType(uri);
                    if (type == null || !type.startsWith("image/")) continue;
                    try (InputStream input = resolver.openInputStream(uri)) {
                        if (input == null || !SourceDigest.matches(input, entry.getValue())) continue;
                    }
                    if (isMediaItem(uri)) {
                        media.add(uri);
                    } else if (isLocalDocument(uri) && supportsDelete(resolver, uri)) {
                        documents.put(uri, entry.getValue());
                    }
                } catch (IOException | RuntimeException unavailable) {
                    // A changed or inaccessible original must be kept.
                }
            }
            activity.runOnUiThread(() -> {
                if (generation != token || activity.isFinishing() || activity.isDestroyed()) return;
                // A mixed external selection must never initiate a second prompt.
                if (!media.isEmpty()) requestMediaDeletion(activity, media, done);
                else if (!documents.isEmpty()) confirmDocuments(activity, token, documents, done);
                else done.accept(0);
            });
        });
    }

    private static boolean isLocalDocument(Uri uri) {
        if (!"content".equals(uri.getScheme())) return false;
        String authority = uri.getAuthority();
        if (!"com.android.providers.media.documents".equals(authority)
                && !"com.android.externalstorage.documents".equals(authority)
                && !"com.android.providers.downloads.documents".equals(authority)) return false;
        // Do not depend on package visibility via isDocumentUri().
        List<String> parts = uri.getPathSegments();
        return parts.size() == 2 && "document".equals(parts.get(0)) && !parts.get(1).isEmpty();
    }

    private static boolean isMediaItem(Uri uri) {
        if (Build.VERSION.SDK_INT < 30 || !"content".equals(uri.getScheme())
                || !MediaStore.AUTHORITY.equals(uri.getAuthority())) return false;
        List<String> parts = uri.getPathSegments();
        return parts.size() == 4 && "images".equals(parts.get(1)) && "media".equals(parts.get(2))
                && parts.get(3).matches("[0-9]+") && !"picker".equals(parts.get(0));
    }

    private static boolean supportsDelete(ContentResolver resolver, Uri uri) {
        try (Cursor cursor = resolver.query(uri, new String[]{Document.COLUMN_FLAGS}, null, null, null)) {
            return cursor != null && cursor.moveToFirst() && (cursor.getInt(0) & Document.FLAG_SUPPORTS_DELETE) != 0;
        }
    }

    private void confirmDocuments(Activity activity, int token, Map<Uri, String> documents,
                                  Consumer<Integer> done) {
        new AlertDialog.Builder(activity)
                .setTitle("删除相册中的 " + documents.size() + " 张原图？")
                .setMessage("已核对拾略中的副本。删除可能无法撤销，卸载拾略也会清除应用内副本。")
                .setNegativeButton("保留原图", (dialog, which) -> done.accept(-1))
                .setOnCancelListener(dialog -> done.accept(-1))
                .setPositiveButton("确认删除", (dialog, which) -> {
                    if (generation != token) return;
                    worker.execute(() -> {
                        int deleted = 0;
                        ContentResolver resolver = activity.getContentResolver();
                        for (Map.Entry<Uri, String> entry : documents.entrySet()) {
                            if (generation != token) return;
                            Uri uri = entry.getKey();
                            try {
                                // The file may have changed while the confirmation was visible.
                                try (InputStream input = resolver.openInputStream(uri)) {
                                    if (input == null || !SourceDigest.matches(input, entry.getValue())) continue;
                                }
                                if (generation == token && DocumentsContract.deleteDocument(resolver, uri)) deleted++;
                            } catch (IOException | RuntimeException unavailable) {
                                // Never retry by filename or filesystem path.
                            }
                        }
                        int total = deleted;
                        activity.runOnUiThread(() -> done.accept(total));
                    });
                }).show();
    }

    // Android 11+ displays its own confirmation and performs the requested deletion.
    private void requestMediaDeletion(Activity activity, List<Uri> media, Consumer<Integer> done) {
        if (media.isEmpty() || Build.VERSION.SDK_INT < 30) {
            done.accept(0);
            return;
        }
        try {
            IntentSenderRequest request = new IntentSenderRequest.Builder(
                    MediaStore.createDeleteRequest(activity.getContentResolver(), media)).build();
            onDelete = accepted -> done.accept(accepted ? media.size() : -1);
            deleteMedia.launch(request);
        } catch (RuntimeException denied) {
            onDelete = null;
            done.accept(0);
        }
    }

    void close() {
        clear();
        worker.shutdownNow();
    }
}
