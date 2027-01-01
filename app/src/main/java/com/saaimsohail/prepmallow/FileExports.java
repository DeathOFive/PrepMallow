/* Copyright (C) 2026 Saaim Sohail
 * SPDX-License-Identifier: GPL-3.0-only
 */
package com.saaimsohail.prepmallow;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.net.Uri;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.UUID;

final class FileExports {
    private static final long MAX_OUTPUT_BYTES = 256_000_000L;
    private static final int MAX_CHUNK_BYTES = 256 * 1024;
    private static final long CACHE_TTL_MS = 24L * 60 * 60 * 1000;

    private final Context context;
    private Transfer active;

    FileExports(Context context) { this.context = context; }

    static final class Output {
        final String id;
        final String name;
        final String mime;
        final String action;
        final boolean share;

        Output(String id, String name, String mime, String action) {
            this.id = id;
            this.name = name;
            this.mime = mime;
            this.action = action;
            this.share = "share".equals(action);
        }

        Uri uri(String packageName) {
            return new Uri.Builder().scheme("content").authority(packageName + ".exports")
                .appendPath(id).appendPath(name).build();
        }
    }

    private static final class Transfer {
        final Output output;
        final FileOutputStream stream;
        final long total;
        long written;

        Transfer(Output output, FileOutputStream stream, long total) {
            this.output = output;
            this.stream = stream;
            this.total = total;
        }
    }

    synchronized String begin(String action, String name, String mime, long total) {
        if (active != null || total < 0 || total > MAX_OUTPUT_BYTES
            || (!"save".equals(action) && !"saveAs".equals(action) && !"share".equals(action))) return "";
        String id = UUID.randomUUID().toString().replace("-", "");
        Output output = new Output(id, safeName(name), safeMime(mime), action);
        File file = file(context, id);
        if (!file.getParentFile().mkdirs()) return "";
        try {
            active = new Transfer(output, new FileOutputStream(file), total);
            return id;
        } catch (IOException problem) {
            remove(context, id);
            return "";
        }
    }

    synchronized boolean append(String id, String base64) {
        if (active == null || !active.output.id.equals(id) || base64 == null
            || base64.length() > (MAX_CHUNK_BYTES + 2) / 3 * 4) return false;
        try {
            byte[] bytes = Base64.decode(base64, Base64.NO_WRAP);
            if (bytes.length > MAX_CHUNK_BYTES || bytes.length > active.total - active.written) return false;
            active.stream.write(bytes);
            active.written += bytes.length;
            return true;
        } catch (IOException | IllegalArgumentException problem) {
            cancel(id);
            return false;
        }
    }

    synchronized Output finish(String id) {
        if (active == null || !active.output.id.equals(id)) return null;
        Transfer finished = active;
        active = null;
        try {
            finished.stream.close();
            if (finished.written == finished.total) return finished.output;
        } catch (IOException ignored) { }
        remove(context, id);
        return null;
    }

    synchronized void cancel(String id) {
        if (active == null || !active.output.id.equals(id)) return;
        try { active.stream.close(); }
        catch (IOException ignored) { }
        active = null;
        remove(context, id);
    }

    synchronized void close() {
        if (active != null) cancel(active.output.id);
    }

    /**
     * Persists the exported payload directly into Android Scoped Storage (MediaStore) on API 29+
     * so saved PDFs, images, and archives survive app uninstall without broad storage permissions.
     */
    String saveToMediaStore(Output output) throws IOException {
        ContentResolver resolver = context.getContentResolver();
        boolean isImage = output.mime.startsWith("image/") && !output.mime.equals("image/svg+xml");
        Uri collection = isImage
            ? MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
            : MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
        String folder = (isImage ? Environment.DIRECTORY_PICTURES : Environment.DIRECTORY_DOWNLOADS) + "/PrepMallow";

        ContentValues values = new ContentValues();
        values.put(MediaStore.MediaColumns.DISPLAY_NAME, output.name);
        values.put(MediaStore.MediaColumns.MIME_TYPE, output.mime);
        values.put(MediaStore.MediaColumns.RELATIVE_PATH, folder);
        values.put(MediaStore.MediaColumns.IS_PENDING, 1);

        Uri itemUri = resolver.insert(collection, values);
        if (itemUri == null) throw new IOException("MediaStore could not allocate destination");
        try {
            try (FileInputStream source = new FileInputStream(file(context, output.id));
                 OutputStream target = resolver.openOutputStream(itemUri, "w")) {
                if (target == null) throw new IOException("MediaStore stream unavailable");
                byte[] buffer = new byte[64 * 1024];
                for (int count; (count = source.read(buffer)) != -1;) {
                    target.write(buffer, 0, count);
                }
            }
            ContentValues complete = new ContentValues();
            complete.put(MediaStore.MediaColumns.IS_PENDING, 0);
            resolver.update(itemUri, complete, null, null);
            return folder + "/" + output.name;
        } catch (IOException | RuntimeException error) {
            try { resolver.delete(itemUri, null, null); }
            catch (RuntimeException ignored) { }
            throw error instanceof IOException ? (IOException) error : new IOException(error);
        }
    }

    void prune(String keepId) {
        File[] dirs = root(context).listFiles();
        if (dirs == null) return;
        long cutoff = System.currentTimeMillis() - CACHE_TTL_MS;
        for (File dir : dirs) {
            String id = dir.getName();
            if (validId(id) && !id.equals(keepId) && dir.lastModified() < cutoff) remove(context, id);
        }
    }

    private static File root(Context context) { return new File(context.getCacheDir(), "exports"); }

    static boolean validId(String id) { return id != null && id.matches("[a-f0-9]{32}"); }

    static File file(Context context, String id) { return new File(new File(root(context), id), "payload"); }

    static void remove(Context context, String id) {
        if (!validId(id)) return;
        File file = file(context, id);
        file.delete();
        file.getParentFile().delete();
    }

    static String safeName(String input) {
        if (input == null) return "PrepMallow-file";
        String name = input.replace('/', '_').replace((char) 92, '_').replace(':', '_')
            .replaceAll("\\p{Cntrl}", "_").trim();
        if (name.isEmpty() || name.equals(".") || name.equals("..")) return "PrepMallow-file";
        int length = name.codePointCount(0, name.length());
        return length > 140 ? name.substring(0, name.offsetByCodePoints(0, 140)) : name;
    }

    private static String safeMime(String input) {
        return input != null && input.length() < 100 && input.matches("[a-zA-Z0-9.+-]+/[a-zA-Z0-9.+-]+")
            ? input : "application/octet-stream";
    }
}
