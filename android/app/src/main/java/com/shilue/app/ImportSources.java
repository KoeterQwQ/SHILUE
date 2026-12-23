package com.shilue.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ContentResolver;
import android.content.Intent;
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
    private ActivityResultLauncher<Intent> reselect;
    private Consumer<Boolean> onDelete;
    private Consumer<List<Uri>> onReselect;

    void register(ComponentActivity activity) {
        deleteMedia = activity.registerForActivityResult(
                new ActivityResultContracts.StartIntentSenderForResult(), reply -> {
                    Consumer<Boolean> callback = onDelete;
                    onDelete = null;
                    if (callback != null) callback.accept(reply.getResultCode() == Activity.RESULT_OK);
                });
        reselect = activity.registerForActivityResult(
                new ActivityResultContracts.StartActivityForResult(), reply -> {
                    Consumer<List<Uri>> callback = onReselect;
                    onReselect = null;
                    if (callback != null) callback.accept(new ActivityResultContracts.OpenMultipleDocuments()
                            .parseResult(reply.getResultCode(), reply.getData()));
                });
    }

    void clear() {
        generation++;
        selection.clear();
        batch = "";
        onReselect = null;
        onDelete = null;
    }

    // Record the original indexes even for read-only pickers. Eligibility is checked
    // separately, after the user opts in, never by guessing a path or a media ID.
    void remember(Uri[] uris) {
        clear();
        if (uris == null) return;
        for (int i = 0; i < uris.length; i++) {
            if (uris[i] != null) selection.put(i, uris[i]);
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
        prepare(activity, token, targets, null, done);
    }

    // On a second selection require a one-to-one digest match with this batch.
    private void prepare(Activity activity, int token, Map<Uri, String> targets,
                         List<String> remaining, Consumer<Integer> done) {
        worker.execute(() -> {
            ContentResolver resolver = activity.getContentResolver();
            Map<Uri, String> documents = new LinkedHashMap<>();
            List<Uri> media = new ArrayList<>();
            List<String> readOnly = new ArrayList<>();
            for (Map.Entry<Uri, String> entry : targets.entrySet()) {
                if (generation != token) return;
                Uri uri = entry.getKey();
                boolean document = isLocalDocument(uri);
                boolean direct = isMediaItem(uri);
                if (!document && !direct) {
                    if (remaining == null) readOnly.add(entry.getValue());
                    continue;
                }
                try {
                    String type = resolver.getType(uri);
                    if (type == null || !type.startsWith("image/")) continue;
                    String hash;
                    try (InputStream input = resolver.openInputStream(uri)) {
                        hash = input == null ? null : SourceDigest.read(input);
                    }
                    if (hash == null || (remaining == null ? !hash.equals(entry.getValue()) : !remaining.remove(hash))) continue;
                    if (document && supportsDelete(resolver, uri)) {
                        documents.put(uri, hash);
                    } else if (direct) {
                        media.add(uri);
                    } else if (remaining == null) {
                        readOnly.add(hash);
                    }
                } catch (IOException | RuntimeException unavailable) {
                    // Missing files, revoked grants and failed reads stay untouched.
                }
            }
            activity.runOnUiThread(() -> {
                if (generation != token || activity.isFinishing() || activity.isDestroyed()) return;
                if (documents.isEmpty() && media.isEmpty() && !readOnly.isEmpty()) {
                    offerLocalSelection(activity, token, readOnly, done);
                } else if (documents.isEmpty()) {
                    requestMediaDeletion(activity, media, 0, done);
                } else {
                    confirmDocuments(activity, token, documents, media, done);
                }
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

    private void offerLocalSelection(Activity activity, int token, List<String> hashes, Consumer<Integer> done) {
        new AlertDialog.Builder(activity)
                .setTitle("当前来源只允许读取")
                .setMessage("可从系统文件中重新选择要删除的本机原图。仅匹配本次已保存的图片，删除前还会请你确认。")
                .setNegativeButton("保留原图", (dialog, which) -> done.accept(-1))
                .setOnCancelListener(dialog -> done.accept(-1))
                .setPositiveButton("选择原图", (dialog, which) -> {
                    if (generation != token) return;
                    onReselect = items -> {
                        if (generation != token) return;
                        if (items.isEmpty()) { done.accept(-1); return; }
                        if (items.size() > hashes.size()) { done.accept(0); return; }
                        Map<Uri, String> selected = new LinkedHashMap<>();
                        for (Uri uri : items) selected.put(uri, null);
                        prepare(activity, token, selected, hashes, done);
                    };
                    try {
                        reselect.launch(new Intent(Intent.ACTION_OPEN_DOCUMENT)
                                .addCategory(Intent.CATEGORY_OPENABLE).setType("image/*")
                                .putExtra(Intent.EXTRA_LOCAL_ONLY, true)
                                .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, hashes.size() > 1));
                    } catch (RuntimeException unavailable) {
                        onReselect = null;
                        done.accept(0);
                    }
                }).show();
    }

    private void confirmDocuments(Activity activity, int token, Map<Uri, String> documents,
                                  List<Uri> media, Consumer<Integer> done) {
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
                        activity.runOnUiThread(() -> {
                            if (generation == token) requestMediaDeletion(activity, media, total, done);
                        });
                    });
                }).show();
    }

    // Android 11+ displays its own confirmation and performs the requested deletion.
    private void requestMediaDeletion(Activity activity, List<Uri> media, int deleted, Consumer<Integer> done) {
        if (media.isEmpty() || Build.VERSION.SDK_INT < 30) {
            done.accept(deleted);
            return;
        }
        try {
            IntentSenderRequest request = new IntentSenderRequest.Builder(
                    MediaStore.createDeleteRequest(activity.getContentResolver(), media)).build();
            onDelete = accepted -> done.accept(accepted ? deleted + media.size() : (deleted == 0 ? -1 : deleted));
            deleteMedia.launch(request);
        } catch (RuntimeException denied) {
            onDelete = null;
            done.accept(deleted);
        }
    }

    void close() {
        clear();
        worker.shutdownNow();
    }
}
