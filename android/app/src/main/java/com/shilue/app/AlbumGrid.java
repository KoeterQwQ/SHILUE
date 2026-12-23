package com.shilue.app;

import android.content.ContentResolver;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.util.LruCache;
import android.util.Size;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.BaseAdapter;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.TextView;

import java.io.IOException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Only visible cells request thumbnails. Original bytes stay in MediaStore until import. */
final class AlbumGrid extends BaseAdapter implements AutoCloseable {
    private final ExecutorService loader = Executors.newFixedThreadPool(3);
    private final LruCache<Uri, Bitmap> cache = new LruCache<Uri, Bitmap>(16 * 1024 * 1024) {
        @Override protected int sizeOf(Uri uri, Bitmap bitmap) {
            return bitmap.getAllocationByteCount();
        }
    };
    private final ContentResolver resolver;
    private final Size size;
    private final int accent;
    private final ArrayList<Uri> selected;
    private List<Uri> images = Collections.emptyList();
    private volatile int generation;

    AlbumGrid(Context context, int accent, ArrayList<Uri> selected) {
        resolver = context.getContentResolver();
        this.accent = accent;
        this.selected = selected;
        int side = Math.min(480, Math.round(130 * context.getResources().getDisplayMetrics().density));
        size = new Size(side, side);
    }

    void show(List<Uri> images) {
        this.images = images;
        notifyDataSetChanged();
    }

    void clearAccess() {
        generation++;
        cache.evictAll();
        show(Collections.emptyList());
    }

    @Override public int getCount() { return images.size(); }
    @Override public Uri getItem(int position) { return images.get(position); }
    @Override public long getItemId(int position) { return position; }

    @Override public View getView(int position, View recycled, ViewGroup parent) {
        Tile tile = recycled instanceof Tile ? (Tile) recycled : new Tile(parent.getContext());
        Uri uri = getItem(position);
        int order = selected.indexOf(uri) + 1;
        tile.setContentDescription("图片 " + (position + 1) + (order == 0 ? "，未选" : "，已选第 " + order + " 张"));
        tile.number.setText(order == 0 ? "" : Integer.toString(order));
        tile.circle.setColor(order == 0 ? 0x55000000 : accent);
        tile.shade.setVisibility(order == 0 ? View.INVISIBLE : View.VISIBLE);
        int token = generation;
        if (uri.equals(tile.bound) && tile.token == token) return tile;
        tile.token = token;
        tile.bound = uri;
        Bitmap cached = cache.get(uri);
        tile.image.setImageBitmap(cached);
        if (cached == null) {
            loader.execute(() -> {
                if (generation != token || !uri.equals(tile.bound)) return;
                try {
                    Bitmap thumbnail = resolver.loadThumbnail(uri, size, null);
                    tile.post(() -> {
                        if (token != generation) return;
                        cache.put(uri, thumbnail);
                        if (uri.equals(tile.bound)) tile.image.setImageBitmap(thumbnail);
                    });
                } catch (IOException | RuntimeException unavailable) {
                    tile.post(() -> {
                        if (token == generation && uri.equals(tile.bound)) {
                            tile.image.setImageResource(android.R.drawable.ic_menu_gallery);
                        }
                    });
                }
            });
        }
        return tile;
    }

    @Override public void close() {
        loader.shutdownNow();
        clearAccess();
    }

    private static final class Tile extends FrameLayout {
        final ImageView image;
        final View shade;
        final TextView number;
        final GradientDrawable circle = new GradientDrawable();
        volatile Uri bound;
        int token;

        Tile(Context context) {
            super(context);
            float density = getResources().getDisplayMetrics().density;
            setBackgroundColor(0x20888888);
            image = new ImageView(context);
            image.setScaleType(ImageView.ScaleType.CENTER_CROP);
            addView(image);
            shade = new View(context);
            shade.setBackgroundColor(0x44000000);
            addView(shade);
            number = new TextView(context);
            number.setGravity(Gravity.CENTER);
            number.setTextColor(Color.WHITE);
            number.setTypeface(Typeface.DEFAULT_BOLD);
            number.setTextSize(13);
            circle.setShape(GradientDrawable.OVAL);
            circle.setStroke(Math.round(1.5f * density), Color.WHITE);
            number.setBackground(circle);
            int side = Math.round(28 * density);
            LayoutParams pos = new LayoutParams(side, side, Gravity.TOP | Gravity.END);
            pos.topMargin = pos.rightMargin = Math.round(7 * density);
            addView(number, pos);
        }

        @Override protected void onMeasure(int width, int height) {
            super.onMeasure(width, MeasureSpec.makeMeasureSpec(MeasureSpec.getSize(width), MeasureSpec.EXACTLY));
        }
    }
}
