package io.github.m7mdloverrr.quran.studio

import io.github.m7mdloverrr.quran.data.*

import io.github.m7mdloverrr.quran.data.shown
import android.content.ContentValues
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Environment
import android.provider.MediaStore
import android.text.Layout
import android.text.StaticLayout
import android.text.TextDirectionHeuristics
import android.text.TextPaint
import androidx.annotation.OptIn
import androidx.core.content.res.ResourcesCompat
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DataSpec
import androidx.media3.common.Effect
import androidx.media3.effect.BitmapOverlay
import androidx.media3.effect.TextureOverlay
import androidx.media3.effect.OverlayEffect
import androidx.media3.common.OverlaySettings
import androidx.media3.effect.Presentation
import androidx.media3.effect.RgbAdjustment
import androidx.media3.effect.StaticOverlaySettings
import androidx.media3.transformer.Composition
import androidx.media3.transformer.DefaultEncoderFactory
import androidx.media3.transformer.VideoEncoderSettings
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.EditedMediaItemSequence
import androidx.media3.transformer.Effects
import androidx.media3.transformer.ExportException
import androidx.media3.transformer.ExportResult
import androidx.media3.transformer.Transformer
import com.google.common.collect.ImmutableList
import io.github.m7mdloverrr.quran.R
import io.github.m7mdloverrr.quran.audio.AudioCache
import io.github.m7mdloverrr.quran.data.AyahTimings
import io.github.m7mdloverrr.quran.data.Ayah
import io.github.m7mdloverrr.quran.data.Reciter
import io.github.m7mdloverrr.quran.data.ar
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withContext
import java.io.File
import java.util.Locale
import kotlin.coroutines.coroutineContext
import kotlin.math.max
import kotlin.math.min

class Background(val id: String, val nameAr: String, val thumb: Int, val credit: String) {
    val uri: Uri get() = Uri.parse("asset:///backgrounds/$id.mp4")
}

val Backgrounds = listOf(
    Background("waterfall", TR("شلال", "Wasserfall"), R.drawable.bg_waterfall, "Llywelyn2000, CC BY-SA 4.0 — Wikimedia Commons"),
    Background("forest", TR("غابة", "Wald"), R.drawable.bg_forest, "Queen Asali, CC BY-SA 4.0 — Wikimedia Commons"),
    Background("ocean", TR("بحر", "Meer"), R.drawable.bg_ocean, "Nature video, HD - 4K, CC BY 3.0 — Wikimedia Commons"),
    Background("mountains", TR("جبال", "Berge"), R.drawable.bg_mountains, "Pastelitodepapa, CC0 — Wikimedia Commons"),
    Background("rain", TR("مطر", "Regen"), R.drawable.bg_rain, "Shishirdasika, CC BY-SA 4.0 — Wikimedia Commons"),
    Background("sunset", TR("غروب", "Sonnenuntergang"), R.drawable.bg_sunset, "Ian Furst, CC BY-SA 4.0 — Wikimedia Commons"),
)

val TextColors = listOf(0xFFFFFFFF, 0xFFF4D58D, 0xFFBDEFD9, 0xFF111111)

data class StudioStyle(
    val font: Int = 0,
    val size: Float = 1f,
    val color: Long = 0xFFFFFFFF,
    val position: Int = 1,
    val shadow: Boolean = true,
    val dim: Float = 0.35f,
)

enum class Aspect(val label: String, val w: Int, val h: Int) {
    Portrait("9:16", 9, 16), Landscape("16:9", 16, 9), Square("1:1", 1, 1);

    /** Output size whose short side equals [shortSide], rounded to even pixels. */
    fun size(shortSide: Int): Pair<Int, Int> =
        if (w <= h) shortSide to (shortSide * h / w) / 2 * 2 else (shortSide * w / h) / 2 * 2 to shortSide
}

class VerseClip(val ayah: Ayah, val file: File, val durationUs: Long)

class VerseRenderer(context: Context, val cfg: StudioStyle, private val surahName: String, private val reciterName: String) {
    private val typeface: Typeface =
        if (cfg.font == 0) ResourcesCompat.getFont(context, when (io.github.m7mdloverrr.quran.data.Scripts.index) { 0 -> R.font.kfgqpc_hafs; 3 -> R.font.indopak; else -> R.font.amiri_quran }) ?: Typeface.SERIF
        else Typeface.create(Typeface.SERIF, Typeface.NORMAL)

    fun render(w: Int, h: Int, ayah: Ayah): Bitmap {
        val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        draw(Canvas(bmp), w, h, ayah)
        return bmp
    }

    fun draw(canvas: Canvas, w: Int, h: Int, ayah: Ayah) {
        val unit = min(w, h) / 1080f
        val paint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            typeface = this@VerseRenderer.typeface
            color = cfg.color.toInt()
            textSize = 72f * unit * cfg.size
            if (cfg.shadow) setShadowLayer(14f * unit, 0f, 4f * unit, 0xD0000000.toInt())
        }
        val text = ayah.shown + (if (io.github.m7mdloverrr.quran.data.Scripts.index == 0) " " else " \u06DD") + ayah.number.arq()
        val maxW = (w * 0.86f).toInt()
        val maxH = h * 0.62f
        var layout: StaticLayout
        while (true) {
            layout = StaticLayout.Builder.obtain(text, 0, text.length, paint, maxW)
                .setAlignment(Layout.Alignment.ALIGN_CENTER)
                .setTextDirection(TextDirectionHeuristics.RTL)
                .setLineSpacing(0f, 1.2f)
                .build()
            if (layout.height <= maxH || paint.textSize < 22f * unit) break
            paint.textSize *= 0.92f
        }
        val top = when (cfg.position) {
            0 -> h * 0.10f
            2 -> h * 0.86f - layout.height
            else -> (h - layout.height) / 2f
        }
        canvas.save()
        canvas.translate((w - maxW) / 2f, top)
        layout.draw(canvas)
        canvas.restore()
        val cap = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            color = cfg.color.toInt()
            alpha = 220
            textSize = 34f * unit
            textAlign = Paint.Align.CENTER
            if (cfg.shadow) setShadowLayer(10f * unit, 0f, 3f * unit, 0xD0000000.toInt())
        }
        val capY = if (cfg.position == 2) top - 36f * unit else top + layout.height + 64f * unit
        canvas.drawText(TR("$surahName • الآية ${ayah.number.ar()} • $reciterName", "$surahName • Vers ${ayah.number.ar()} • $reciterName"), w / 2f, capY, cap)
    }
}

class AudioMissing(val ayah: Ayah) : Exception()

private val layouts = HashMap<String, Pair<Long, Double>>()

/** First MP3 frame offset and bytes per millisecond of a constant-bitrate MPEG-1 Layer III file. */
@OptIn(UnstableApi::class)
private fun mp3Layout(factory: androidx.media3.datasource.DataSource.Factory, url: String): Pair<Long, Double>? {
    layouts[url]?.let { return it }
    val ds = factory.createDataSource()
    val head = ByteArray(256 * 1024)
    var n = 0
    try {
        ds.open(DataSpec.Builder().setUri(url).setPosition(0).setLength(head.size.toLong()).build())
        while (n < head.size) {
            val r = ds.read(head, n, head.size - n)
            if (r == C.RESULT_END_OF_INPUT) break
            n += r
        }
    } finally {
        ds.close()
    }
    fun b(i: Int) = head[i].toInt() and 0xFF
    var i = if (n > 10 && head[0] == 'I'.code.toByte() && head[1] == 'D'.code.toByte() && head[2] == '3'.code.toByte())
        10 + ((b(6) shl 21) or (b(7) shl 14) or (b(8) shl 7) or b(9)) else 0
    while (i + 3 < n && !(b(i) == 0xFF && (b(i + 1) and 0xFE) == 0xFA)) i++
    if (i + 3 >= n) return null
    val kbps = intArrayOf(0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0)[b(i + 2) shr 4]
    if (kbps == 0) return null
    return (i.toLong() to kbps / 8.0).also { layouts[url] = it }
}

@OptIn(UnstableApi::class)
suspend fun prepareAudio(ctx: Context, reciter: Reciter, ayahs: List<Ayah>, progress: (Float) -> Unit): List<VerseClip> =
    withContext(Dispatchers.IO) {
        val dir = File(ctx.cacheDir, "studio/${reciter.id}").apply { mkdirs() }
        val factory = AudioCache.dataSourceFactory(ctx)
        ayahs.mapIndexed { i, a ->
            coroutineContext.ensureActive()
            val f = File(dir, String.format(Locale.US, "%03d%03d.mp3", a.surah, a.number))
            if (!f.exists() || f.length() == 0L) {
                val tmp = File(f.path + ".part")
                val ds = factory.createDataSource()
                try {
                    val url = reciter.url(a.surah, a.number)
                    val clip = AyahTimings.clip(ctx, reciter, a.surah, a.number)
                    ds.open(
                        if (clip == null) DataSpec(Uri.parse(url))
                        else {
                            val (first, bytesPerMs) = mp3Layout(factory, url) ?: throw AudioMissing(a)
                            DataSpec.Builder().setUri(url)
                                .setPosition(first + (clip.first * bytesPerMs).toLong())
                                .setLength(((clip.second - clip.first) * bytesPerMs).toLong())
                                .build()
                        },
                    )
                    tmp.outputStream().use { out ->
                        val buf = ByteArray(64 * 1024)
                        while (true) {
                            val n = ds.read(buf, 0, buf.size)
                            if (n == C.RESULT_END_OF_INPUT) break
                            out.write(buf, 0, n)
                        }
                    }
                } catch (e: androidx.media3.datasource.HttpDataSource.InvalidResponseCodeException) {
                    throw AudioMissing(a)
                } finally {
                    ds.close()
                }
                tmp.renameTo(f)
            }
            val mmr = MediaMetadataRetriever()
            val ms = try {
                mmr.setDataSource(f.path)
                mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull() ?: 0L
            } finally {
                mmr.release()
            }
            if (ms <= 0) { f.delete(); throw AudioMissing(a) }
            progress((i + 1f) / ayahs.size)
            // Small margin below the container duration so each clip is fully decodable and verse timing never drifts.
            VerseClip(a, f, (ms - 60).coerceAtLeast(200) * 1000L)
        }
    }

/** Builds a real MP4: looping background video + verse-by-verse recitation + synchronized Quran text overlay. */
@OptIn(UnstableApi::class)
fun startExport(
    ctx: Context,
    clips: List<VerseClip>,
    background: Uri,
    width: Int,
    height: Int,
    renderer: VerseRenderer,
    out: File,
    onDone: () -> Unit,
    onError: (ExportException) -> Unit,
): Transformer {
    val starts = clips.runningFold(0L) { acc, c -> acc + c.durationUs }
    val overlay = object : BitmapOverlay() {
        private var current = -1
        private var bitmap: Bitmap? = null
        private var base = 0L
        private var prev = -1L

        private fun timeline(t: Long): Long {
            if (prev >= 0 && t < prev) base += prev + 33_333
            prev = t
            return base + t
        }

        private fun indexAt(abs: Long): Int {
            val i = starts.indexOfLast { it <= abs }.coerceIn(0, clips.lastIndex)
            return i
        }

        private var lastAbs = 0L

        override fun getBitmap(presentationTimeUs: Long): Bitmap {
            lastAbs = timeline(presentationTimeUs)
            val i = indexAt(lastAbs)
            if (i != current || bitmap == null) {
                bitmap = renderer.render(width, height, clips[i].ayah)
                current = i
            }
            return bitmap!!
        }

        override fun getOverlaySettings(presentationTimeUs: Long): OverlaySettings {
            val i = indexAt(lastAbs)
            val alpha = ((lastAbs - starts[i]) / 350_000f).coerceIn(0f, 1f)
            return StaticOverlaySettings.Builder().setAlphaScale(alpha).build()
        }
    }
    val dim = 1f - renderer.cfg.dim
    val bg = EditedMediaItem.Builder(MediaItem.fromUri(background))
        .setRemoveAudio(true)
        .setEffects(
            Effects(
                ImmutableList.of(),
                ImmutableList.of<Effect>(
                    Presentation.createForWidthAndHeight(width, height, Presentation.LAYOUT_SCALE_TO_FIT_WITH_CROP),
                    RgbAdjustment.Builder().setRedScale(dim).setGreenScale(dim).setBlueScale(dim).build(),
                    OverlayEffect(ImmutableList.of<TextureOverlay>(overlay)),
                ),
            ),
        )
        .build()
    val audio = clips.map { c ->
        EditedMediaItem.Builder(
            MediaItem.Builder().setUri(Uri.fromFile(c.file))
                .setClippingConfiguration(MediaItem.ClippingConfiguration.Builder().setEndPositionUs(c.durationUs).build())
                .build(),
        ).build()
    }
    val composition = Composition.Builder(
        EditedMediaItemSequence.Builder(audio).build(),
        EditedMediaItemSequence.Builder(bg).setIsLooping(true).build(),
    ).build()
    val transformer = Transformer.Builder(ctx)
        .setVideoMimeType(MimeTypes.VIDEO_H264)
        .setAudioMimeType(MimeTypes.AUDIO_AAC)
        .addListener(object : Transformer.Listener {
            override fun onCompleted(composition: Composition, exportResult: ExportResult) = onDone()
            override fun onError(composition: Composition, exportResult: ExportResult, exportException: ExportException) = onError(exportException)
        })
        .build()
    transformer.start(composition, out.path)
    return transformer
}

/** One still frame from the background video, scaled to fit inside [box]x[box]; no video decoder stays open. */
private fun backgroundFrame(ctx: Context, uri: Uri, box: Int): Bitmap? {
    val mmr = MediaMetadataRetriever()
    return try {
        if (uri.scheme == "asset") ctx.assets.openFd(uri.path!!.trimStart('/')).use { mmr.setDataSource(it.fileDescriptor, it.startOffset, it.length) }
        else mmr.setDataSource(ctx, uri)
        mmr.getScaledFrameAtTime(1_000_000, MediaMetadataRetriever.OPTION_CLOSEST_SYNC, box, box)
    } catch (e: Exception) {
        null
    } finally {
        mmr.release()
    }
}

/**
 * Low-memory export for weak phones: one still picture per verse (background frame + dim + text)
 * at a low frame rate, so no background video is decoded and no GL overlay runs.
 */
@OptIn(UnstableApi::class)
suspend fun startSafeExport(
    ctx: Context,
    clips: List<VerseClip>,
    background: Uri,
    width: Int,
    height: Int,
    renderer: VerseRenderer,
    out: File,
    onDone: () -> Unit,
    onError: (ExportException) -> Unit,
): Transformer {
    val images = withContext(Dispatchers.Default) {
        val dir = File(out.parentFile, "frames").apply { deleteRecursively(); mkdirs() }
        val bg = backgroundFrame(ctx, background, max(width, height))
        val frame = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(frame)
        val bgPaint = Paint(Paint.FILTER_BITMAP_FLAG)
        try {
            clips.mapIndexed { i, c ->
                coroutineContext.ensureActive()
                canvas.drawColor(android.graphics.Color.BLACK)
                bg?.let { b ->
                    val s = max(width / b.width.toFloat(), height / b.height.toFloat())
                    val dw = b.width * s
                    val dh = b.height * s
                    canvas.drawBitmap(b, null, RectF((width - dw) / 2f, (height - dh) / 2f, (width + dw) / 2f, (height + dh) / 2f), bgPaint)
                }
                canvas.drawColor(android.graphics.Color.argb((renderer.cfg.dim * 255).toInt(), 0, 0, 0))
                renderer.draw(canvas, width, height, c.ayah)
                val f = File(dir, "$i.jpg")
                f.outputStream().use { frame.compress(Bitmap.CompressFormat.JPEG, 92, it) }
                EditedMediaItem.Builder(
                    MediaItem.Builder().setUri(Uri.fromFile(f)).setMimeType(MimeTypes.IMAGE_JPEG)
                        .setImageDurationMs(c.durationUs / 1000).build(),
                ).setFrameRate(10).build()
            }
        } finally {
            bg?.recycle()
            frame.recycle()
        }
    }
    val audio = clips.map { c ->
        EditedMediaItem.Builder(
            MediaItem.Builder().setUri(Uri.fromFile(c.file))
                .setClippingConfiguration(MediaItem.ClippingConfiguration.Builder().setEndPositionUs(c.durationUs).build())
                .build(),
        ).build()
    }
    val composition = Composition.Builder(
        EditedMediaItemSequence.Builder(audio).build(),
        EditedMediaItemSequence.Builder(images).build(),
    ).build()
    val transformer = Transformer.Builder(ctx)
        .setVideoMimeType(MimeTypes.VIDEO_H264)
        .setAudioMimeType(MimeTypes.AUDIO_AAC)
        .setEncoderFactory(
            DefaultEncoderFactory.Builder(ctx)
                .setRequestedVideoEncoderSettings(VideoEncoderSettings.Builder().setBitrate(1_500_000).build())
                .setEnableFallback(true)
                .build(),
        )
        .addListener(object : Transformer.Listener {
            override fun onCompleted(composition: Composition, exportResult: ExportResult) = onDone()
            override fun onError(composition: Composition, exportResult: ExportResult, exportException: ExportException) = onError(exportException)
        })
        .build()
    transformer.start(composition, out.path)
    return transformer
}

fun saveToGallery(ctx: Context, file: File, name: String): Uri {
    val resolver = ctx.contentResolver
    val values = ContentValues().apply {
        put(MediaStore.Video.Media.DISPLAY_NAME, name)
        put(MediaStore.Video.Media.MIME_TYPE, "video/mp4")
        put(MediaStore.Video.Media.RELATIVE_PATH, Environment.DIRECTORY_MOVIES + "/Quran")
        put(MediaStore.Video.Media.IS_PENDING, 1)
    }
    val uri = resolver.insert(MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY), values)
        ?: error("MediaStore insert failed")
    try {
        resolver.openOutputStream(uri)!!.use { o -> file.inputStream().use { it.copyTo(o) } }
        resolver.update(uri, ContentValues().apply { put(MediaStore.Video.Media.IS_PENDING, 0) }, null, null)
    } catch (e: Exception) {
        resolver.delete(uri, null, null)
        throw e
    }
    return uri
}
