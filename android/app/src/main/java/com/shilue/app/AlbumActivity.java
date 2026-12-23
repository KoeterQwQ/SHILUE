package com.shilue.app;

import android.Manifest;
import android.app.AlertDialog;
import android.content.ContentUris;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.MediaStore;
import android.provider.Settings;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.View;
import android.widget.GridView;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import androidx.activity.ComponentActivity;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.annotation.RequiresApi;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import static android.view.ViewGroup.LayoutParams.MATCH_PARENT;
import static android.view.ViewGroup.LayoutParams.WRAP_CONTENT;
import static com.shilue.app.MainActivity.MAX_PICK_ITEMS;

/** Local image selection on Android 11+. Only these exact MediaStore items can be submitted. */
@RequiresApi(30)
public final class AlbumActivity extends ComponentActivity {
    static final String PHOTOS = "photos";
    static final int OPEN_FILES = RESULT_FIRST_USER;
    private static final String REQUESTED = "requestedAlbum";
    private static final int RED = 0xffd70942;
    private final ExecutorService query = Executors.newSingleThreadExecutor();
    private final ArrayList<Uri> selected = new ArrayList<>();
    private boolean requesting, resumed, dark;
    private final ActivityResultLauncher<String[]> permission = registerForActivityResult(
            new ActivityResultContracts.RequestMultiplePermissions(), result -> {
                requesting = false;
                if (resumed) refresh();
            });

    private int generation;
    private int ink, accent;
    private GridView grid;
    private AlbumGrid adapter;
    private TextView confirm, folder, message, manage;
    private String currentFolder = "";
    private Library library;
    private Set<Uri> beforeGrant;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        dark = getIntent().getBooleanExtra("dark", false);
        ink = dark ? Color.WHITE : 0xff1b191a;
        accent = dark ? 0xffff9ab0 : RED;
        buildLayout();
        if (state == null && !hasFullAccess() && !hasPartialAccess()
                && !getPreferences(MODE_PRIVATE).getBoolean(REQUESTED, false)) {
            requestPhotos();
        }
    }

    private String readPermission() {
        return Build.VERSION.SDK_INT >= 33 ? Manifest.permission.READ_MEDIA_IMAGES
                : Manifest.permission.READ_EXTERNAL_STORAGE;
    }

    private boolean hasFullAccess() {
        return checkSelfPermission(readPermission()) == PackageManager.PERMISSION_GRANTED;
    }

    private boolean hasPartialAccess() {
        return Build.VERSION.SDK_INT >= 34 &&
                checkSelfPermission(Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED)
                        == PackageManager.PERMISSION_GRANTED;
    }

    private void requestPhotos() {
        if (requesting) return;
        requesting = true;
        // A first limited grant already involved picking photos. Highlight only new grants,
        // and always require an explicit tap on Import before returning any of them.
        beforeGrant = library == null ? Collections.emptySet() : library.visible;
        getPreferences(MODE_PRIVATE).edit().putBoolean(REQUESTED, true).apply();
        String[] permissions = Build.VERSION.SDK_INT >= 34
                ? new String[]{readPermission(), Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED}
                : new String[]{readPermission()};
        try {
            permission.launch(permissions);
        } catch (RuntimeException unavailable) {
            requesting = false;
            beforeGrant = null;
            if (resumed) refresh();
        }
    }

    @Override protected void onResume() {
        super.onResume();
        resumed = true;
        if (!requesting) refresh();
    }

    @Override protected void onPause() {
        resumed = false;
        generation++;
        super.onPause();
    }

    @Override protected void onDestroy() {
        generation++;
        query.shutdownNow();
        adapter.close();
        super.onDestroy();
    }

    private void refresh() {
        int token = ++generation;
        boolean full = hasFullAccess();
        boolean limited = !full && hasPartialAccess();
        folder.setEnabled(false);
        confirm.setEnabled(false);
        grid.setVisibility(View.GONE);
        adapter.clearAccess();
        message.setVisibility(View.VISIBLE);
        manage.setVisibility(full ? View.GONE : View.VISIBLE);
        manage.setEnabled(!limited);
        Set<Uri> previous = beforeGrant;
        if (!full && !limited) {
            library = null;
            beforeGrant = null;
            selected.clear();
            updateCount();
            message.setText("允许读取照片后，就能在这里选图。\n导入后删除原图需要你再次确认。\n\n也可以点「从文件导入」选择图片。");
            boolean retry = shouldShowRequestPermissionRationale(readPermission());
            manage.setText(retry ? "允许访问照片" : "前往设置");
            manage.setOnClickListener(v -> {
                if (retry) requestPhotos();
                else startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                        Uri.fromParts("package", getPackageName(), null)));
            });
            return;
        }
        manage.setText("管理可见照片");
        manage.setOnClickListener(v -> requestPhotos());
        message.setText("正在读取相册…");
        query.execute(() -> {
            try {
                Library result = loadPhotos();
                runOnUiThread(() -> {
                    if (generation != token) return;
                    library = result;
                    beforeGrant = null;
                    selected.retainAll(result.visible);
                    if (limited && previous != null) {
                        List<Uri> added = new ArrayList<>(result.all);
                        added.removeAll(previous);
                        if (!added.isEmpty() && added.size() + selected.size() <= MAX_PICK_ITEMS) {
                            currentFolder = "";
                            selected.addAll(added);
                        }
                    }
                    manage.setEnabled(true);
                    folder.setEnabled(!result.all.isEmpty());
                    if (result.all.isEmpty()) {
                        message.setText(limited ? "还没有可见的照片，请点「管理可见照片」" : "没有找到本机图片");
                    } else {
                        showFolder(result.folders.containsKey(currentFolder) ? currentFolder : "");
                        message.setVisibility(View.GONE);
                        grid.setVisibility(View.VISIBLE);
                    }
                    updateCount();
                });
            } catch (RuntimeException unavailable) {
                runOnUiThread(() -> {
                    if (generation != token) return;
                    beforeGrant = null;
                    message.setText("无法读取相册，请检查照片权限或从文件导入");
                    manage.setVisibility(View.VISIBLE);
                    manage.setText("重试");
                    manage.setEnabled(true);
                    manage.setOnClickListener(v -> refresh());
                });
            }
        });
    }

    private static final class Library {
        final List<Uri> all = new ArrayList<>();
        final Set<Uri> visible = new HashSet<>();
        final Map<String, List<Uri>> folders = new LinkedHashMap<>();
    }

    private Library loadPhotos() {
        Library result = new Library();
        Uri images = MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL);
        Map<String, Uri> volumes = new LinkedHashMap<>();
        String[] columns = {MediaStore.Images.Media._ID, MediaStore.Images.Media.VOLUME_NAME,
                MediaStore.Images.Media.BUCKET_DISPLAY_NAME};
        try (Cursor rows = getContentResolver().query(images, columns,
                "is_pending=0 AND is_trashed=0", null, "date_added DESC, _id DESC")) {
            if (rows == null) throw new IllegalStateException("Missing MediaStore cursor");
            while (!Thread.currentThread().isInterrupted() && rows.moveToNext()) {
                String volume = rows.getString(1);
                if (TextUtils.isEmpty(volume)) continue;
                Uri base = volumes.computeIfAbsent(volume, MediaStore.Images.Media::getContentUri);
                Uri item = ContentUris.withAppendedId(base, rows.getLong(0));
                if (!result.visible.add(item)) continue;
                result.all.add(item);
                String name = rows.getString(2);
                if (!TextUtils.isEmpty(name)) {
                    result.folders.computeIfAbsent(name, ignored -> new ArrayList<>()).add(item);
                }
            }
        }
        return result;
    }

    private void showFolder(String name) {
        currentFolder = name;
        folder.setText((name.isEmpty() ? "全部照片" : name) + "  ▾");
        adapter.show(name.isEmpty() ? library.all : library.folders.get(name));
        grid.setSelection(0);
    }

    private void chooseFolder() {
        List<String> names = new ArrayList<>();
        names.add("");
        names.addAll(library.folders.keySet());
        String[] labels = new String[names.size()];
        labels[0] = "全部照片   " + library.all.size();
        for (int i = 1; i < labels.length; i++) {
            String name = names.get(i);
            labels[i] = name + "   " + library.folders.get(name).size();
        }
        new AlertDialog.Builder(this, dark ? AlertDialog.THEME_DEVICE_DEFAULT_DARK
                : AlertDialog.THEME_DEVICE_DEFAULT_LIGHT)
                .setItems(labels, (dialog, which) -> {
                    String name = names.get(which);
                    if (library != null && (name.isEmpty() || library.folders.containsKey(name))) showFolder(name);
                }).show();
    }

    private void toggle(Uri uri) {
        if (!selected.remove(uri)) {
            if (selected.size() == MAX_PICK_ITEMS) {
                Toast.makeText(this, "一次最多导入 " + MAX_PICK_ITEMS + " 张", Toast.LENGTH_SHORT).show();
                return;
            }
            selected.add(uri);
        }
        adapter.notifyDataSetChanged();
        updateCount();
    }

    private void updateCount() {
        confirm.setText(selected.isEmpty() ? "导入" : "导入 " + selected.size());
        confirm.setEnabled(!selected.isEmpty());
        confirm.setAlpha(selected.isEmpty() ? 0.42f : 1f);
    }

    private void buildLayout() {
        int paper = dark ? 0xff161616 : Color.WHITE;
        getWindow().setStatusBarColor(paper);
        getWindow().setNavigationBarColor(paper);
        WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        bars.setAppearanceLightStatusBars(!dark);
        bars.setAppearanceLightNavigationBars(!dark);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(paper);
        setContentView(root);

        LinearLayout header = row(root);
        header.addView(button("取消", v -> finish()));
        TextView title = label("选择图片", 21);
        title.setTypeface(Typeface.createFromAsset(getAssets(), "assets/fonts/ZCOOLXiaoWei-Regular.ttf"));
        header.addView(title, new LinearLayout.LayoutParams(0, WRAP_CONTENT, 1));
        confirm = button("导入", v -> {
            if (selected.isEmpty()) return;
            setResult(RESULT_OK, new Intent().putParcelableArrayListExtra(PHOTOS, selected));
            finish();
        });
        confirm.setTextColor(Color.WHITE);
        confirm.setTypeface(Typeface.DEFAULT_BOLD);
        confirm.setMinWidth(dp(74));
        GradientDrawable pill = new GradientDrawable();
        pill.setCornerRadius(dp(24));
        pill.setColor(RED);
        confirm.setBackground(pill);
        header.addView(confirm);
        updateCount();

        LinearLayout filters = row(root);
        folder = button("全部照片  ▾", v -> chooseFolder());
        folder.setGravity(Gravity.CENTER_VERTICAL | Gravity.START);
        filters.addView(folder, new LinearLayout.LayoutParams(0, WRAP_CONTENT, 1));
        manage = button("允许访问照片", v -> requestPhotos());
        manage.setTextColor(accent);
        filters.addView(manage);
        filters.addView(button("从文件导入", v -> {
            setResult(OPEN_FILES);
            finish();
        }));

        message = label("正在读取相册…", 15);
        message.setPadding(dp(24), 0, dp(24), dp(48));
        message.setLineSpacing(dp(5), 1f);
        root.addView(message, new LinearLayout.LayoutParams(MATCH_PARENT, 0, 1));

        grid = new GridView(this);
        grid.setVisibility(View.GONE);
        grid.setNumColumns(GridView.AUTO_FIT);
        grid.setColumnWidth(dp(104));
        grid.setHorizontalSpacing(dp(3));
        grid.setVerticalSpacing(dp(3));
        grid.setStretchMode(GridView.STRETCH_COLUMN_WIDTH);
        // Keep the rightmost thumbnails tappable. FastScroller claims a wide touch strip.
        grid.setFastScrollEnabled(false);
        grid.setVerticalScrollBarEnabled(true);
        grid.setScrollBarSize(dp(2));
        grid.setScrollbarFadingEnabled(true);
        adapter = new AlbumGrid(this, RED, selected);
        grid.setAdapter(adapter);
        grid.setOnItemClickListener((parent, view, position, id) -> toggle(adapter.getItem(position)));
        root.addView(grid, new LinearLayout.LayoutParams(MATCH_PARENT, 0, 1));
    }

    private LinearLayout row(LinearLayout parent) {
        LinearLayout row = new LinearLayout(this);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setPadding(dp(8), dp(3), dp(8), dp(3));
        parent.addView(row, new LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT));
        return row;
    }

    private TextView label(String text, int size) {
        TextView view = new TextView(this);
        view.setText(text);
        view.setTextSize(size);
        view.setTextColor(ink);
        view.setGravity(Gravity.CENTER);
        return view;
    }

    private TextView button(String text, View.OnClickListener click) {
        TextView view = label(text, 15);
        view.setSingleLine();
        view.setEllipsize(TextUtils.TruncateAt.END);
        view.setMinHeight(dp(48));
        view.setPadding(dp(10), 0, dp(10), 0);
        view.setFocusable(true);
        view.setOnClickListener(click);
        return view;
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }
}
