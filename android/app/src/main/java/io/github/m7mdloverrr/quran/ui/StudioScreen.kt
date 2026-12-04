package io.github.m7mdloverrr.quran.ui

import io.github.m7mdloverrr.quran.data.*

import android.app.Application
import android.content.Intent
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.annotation.OptIn
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.media3.common.MediaItem
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.transformer.ProgressHolder
import androidx.media3.transformer.Transformer
import androidx.media3.ui.AspectRatioFrameLayout
import androidx.media3.ui.PlayerView
import io.github.m7mdloverrr.quran.AppViewModel
import io.github.m7mdloverrr.quran.data.Quran
import io.github.m7mdloverrr.quran.data.Reciter
import io.github.m7mdloverrr.quran.data.Reciters
import io.github.m7mdloverrr.quran.data.ar
import io.github.m7mdloverrr.quran.studio.*
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import java.io.IOException
import kotlin.math.roundToInt

@OptIn(UnstableApi::class)
class StudioViewModel(app: Application) : AndroidViewModel(app) {
    val audioPlayer: ExoPlayer = ExoPlayer.Builder(app).build()
    val bgPlayer: ExoPlayer = ExoPlayer.Builder(app).build().apply { volume = 0f; repeatMode = Player.REPEAT_MODE_ONE }
    var surah by mutableIntStateOf(1)
    var from by mutableIntStateOf(1)
    var to by mutableIntStateOf(7)
    var reciter by mutableStateOf<Reciter?>(null)
    var bgIndex by mutableIntStateOf(0)
    var custom by mutableStateOf<Uri?>(null)
    var style by mutableStateOf(StudioStyle())
    var aspect by mutableStateOf(Aspect.Portrait)
    var hd by mutableStateOf(false)
    var status by mutableStateOf<String?>(null)
    var progress by mutableFloatStateOf(-1f)
    var busy by mutableStateOf(false)
    var exporting by mutableStateOf(false)
    var result by mutableStateOf<Uri?>(null)
    var playingIndex by mutableIntStateOf(-1)
    private var job: Job? = null
    private var transformer: Transformer? = null
    private val outDir = File(app.cacheDir, "studio/out")

    init {
        outDir.deleteRecursively()
        audioPlayer.addListener(object : Player.Listener {
            override fun onMediaItemTransition(mediaItem: MediaItem?, reason: Int) {
                if (audioPlayer.mediaItemCount > 0) playingIndex = audioPlayer.currentMediaItemIndex
            }
            override fun onPlaybackStateChanged(state: Int) {
                if (state == Player.STATE_ENDED) playingIndex = -1
            }
        })
        setBackground()
    }

    fun setBackground() {
        bgPlayer.setMediaItem(MediaItem.fromUri(custom ?: Backgrounds[bgIndex].uri))
        bgPlayer.prepare()
        bgPlayer.play()
    }

    fun stopPreview() {
        audioPlayer.stop()
        audioPlayer.clearMediaItems()
        playingIndex = -1
    }

    private suspend fun clips(q: Quran): List<VerseClip> {
        val ayahs = q.surah(surah).ayahs.subList(from - 1, to)
        status = TR("تجهيز التلاوة…", "Rezitation wird vorbereitet…")
        progress = 0f
        return prepareAudio(getApplication(), reciter!!, ayahs) { progress = it }
    }

    private fun errorText(e: Exception) = when (e) {
        is AudioMissing -> TR("تلاوة الآية ${e.ayah.number.ar()} غير متوفرة لهذا القارئ. اختر قارئًا آخر.", "Vers ${e.ayah.number.ar()} ist bei diesem Rezitator nicht verfügbar. Wähle einen anderen.")
        is IOException -> TR("تعذّر تنزيل التلاوة. تحقّق من الاتصال ثم أعد المحاولة.", "Rezitation konnte nicht geladen werden. Verbindung prüfen und erneut versuchen.")
        else -> TR("حدث خطأ: ${e.message}", "Fehler: ${e.message}")
    }

    fun preview(q: Quran) {
        cancel(silent = true)
        job = viewModelScope.launch {
            busy = true
            try {
                val c = clips(q)
                audioPlayer.setMediaItems(c.map { MediaItem.fromUri(Uri.fromFile(it.file)) })
                audioPlayer.prepare()
                audioPlayer.play()
                playingIndex = 0
                status = null
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                status = errorText(e)
            } finally {
                busy = false
                progress = -1f
            }
        }
    }

    fun export(q: Quran, safe: Boolean = false) {
        cancel(silent = true)
        result = null
        job = viewModelScope.launch {
            busy = true
            try {
                val c = clips(q)
                val s = q.surah(surah)
                val (w, h) = aspect.size(if (hd && !safe) 1080 else 720)
                outDir.mkdirs()
                val out = File(outDir, "quran_${System.currentTimeMillis()}.mp4")
                val renderer = VerseRenderer(getApplication(), style, s.title, reciter!!.label)
                status = TR("جارٍ إنشاء الفيديو…", "Video wird erstellt…")
                exporting = true
                progress = 0f
                stopPreview()
                bgPlayer.stop()
                val bgUri = custom ?: Backgrounds[bgIndex].uri
                val onDone: () -> Unit = {
                    transformer = null
                    viewModelScope.launch {
                        try {
                            val name = "Quran_${s.number}_${from}-${to}_${System.currentTimeMillis() / 1000}.mp4"
                            result = withContext(Dispatchers.IO) { saveToGallery(getApplication(), out, name) }
                            status = TR("تم حفظ الفيديو في المعرض (Movies/Quran)", "Video in der Galerie gespeichert (Movies/Quran)")
                        } catch (e: Exception) {
                            status = TR("تعذّر حفظ الفيديو: ${e.message}", "Video konnte nicht gespeichert werden: ${e.message}")
                        } finally {
                            out.delete()
                            finish()
                        }
                    }
                }
                val onError: (androidx.media3.transformer.ExportException) -> Unit = {
                    transformer = null
                    out.delete()
                    status = if (safe) TR("تعذّر التصدير (${it.errorCodeName}). أعد المحاولة.", "Export fehlgeschlagen (${it.errorCodeName}). Bitte erneut versuchen.")
                    else TR("تعذّر التصدير (${it.errorCodeName}). جرّب «تصدير آمن».", "Export fehlgeschlagen (${it.errorCodeName}). Versuche „Sicherer Export“.")
                    finish()
                }
                transformer = if (safe) startSafeExport(getApplication(), c, bgUri, w, h, renderer, out, onDone, onError)
                else startExport(getApplication(), c, bgUri, w, h, renderer, out, onDone, onError)
                val holder = ProgressHolder()
                while (transformer != null) {
                    if (transformer?.getProgress(holder) == Transformer.PROGRESS_STATE_AVAILABLE) progress = holder.progress / 100f
                    delay(300)
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                status = errorText(e)
                finish()
            } catch (e: OutOfMemoryError) {
                transformer?.cancel()
                transformer = null
                status = TR("الذاكرة غير كافية. جرّب «تصدير آمن».", "Nicht genug Speicher. Versuche „Sicherer Export“.")
                finish()
            }
        }
    }

    private fun finish() {
        busy = false
        exporting = false
        progress = -1f
        File(outDir, "frames").deleteRecursively()
        if (bgPlayer.playbackState == Player.STATE_IDLE) { bgPlayer.prepare(); bgPlayer.play() }
    }

    fun cancel(silent: Boolean = false) {
        job?.cancel()
        transformer?.cancel()
        transformer = null
        outDir.listFiles()?.forEach { it.delete() }
        stopPreview()
        if (busy && !silent) status = TR("تم الإلغاء", "Abgebrochen")
        finish()
    }

    override fun onCleared() {
        cancel(silent = true)
        audioPlayer.release()
        bgPlayer.release()
    }
}

@OptIn(UnstableApi::class)
@kotlin.OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun StudioScreen(app: AppViewModel, back: () -> Unit) {
    val vm: StudioViewModel = viewModel()
    val q = app.quran.collectAsState().value ?: return
    val st = app.settings.collectAsState().value ?: return
    val ctx = LocalContext.current
    LaunchedEffect(Unit) {
        app.stop()
        if (vm.reciter == null) vm.reciter = st.reciter
    }
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
        if (uri != null) { vm.custom = uri; vm.setBackground() }
    }
    val view = LocalView.current
    DisposableEffect(vm.busy) {
        view.keepScreenOn = vm.busy
        onDispose { view.keepScreenOn = false }
    }
    var pickSurah by remember { mutableStateOf(false) }
    val surah = q.surah(vm.surah)
    val count = surah.ayahs.size
    fun changed() { vm.stopPreview(); vm.result = null }

    Scaffold(containerColor = Color.Transparent, topBar = {
        TopAppBar(
            title = { Text(TR("استوديو الفيديو", "Video-Studio")) },
            navigationIcon = { IconButton(back) { Icon(Icons.AutoMirrored.Rounded.ArrowBack, TR("رجوع", "Zurück")) } },
        )
    }) { pad ->
        Column(
            Modifier.padding(pad).verticalScroll(rememberScrollState()).padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            val ratio = vm.aspect.w.toFloat() / vm.aspect.h
            val idx = vm.playingIndex.coerceAtLeast(0)
            val ayah = surah.ayahs[(vm.from - 1 + idx).coerceAtMost(vm.to - 1)]
            val renderer = remember(vm.style, vm.surah, vm.reciter) { VerseRenderer(ctx, vm.style, surah.title, vm.reciter?.label ?: "") }
            val (pw, ph) = vm.aspect.size(540)
            val bmp = remember(renderer, ayah, vm.aspect) { renderer.render(pw, ph, ayah).asImageBitmap() }
            Box(
                Modifier.fillMaxWidth(if (ratio < 1f) 0.62f else 1f).align(Alignment.CenterHorizontally)
                    .aspectRatio(ratio).clip(RoundedCornerShape(16.dp)).background(Color.Black),
            ) {
                AndroidView({
                    PlayerView(it).apply {
                        useController = false
                        resizeMode = AspectRatioFrameLayout.RESIZE_MODE_ZOOM
                        player = vm.bgPlayer
                    }
                }, Modifier.matchParentSize())
                Box(Modifier.matchParentSize().background(Color.Black.copy(alpha = vm.style.dim)))
                Image(bmp, null, Modifier.matchParentSize(), contentScale = ContentScale.FillBounds)
            }

            Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                if (vm.playingIndex >= 0) {
                    OutlinedButton({ vm.stopPreview() }, Modifier.weight(1f)) { Icon(Icons.Rounded.Stop, null); Spacer(Modifier.width(6.dp)); Text(TR("إيقاف", "Stopp")) }
                } else {
                    OutlinedButton({ vm.preview(q) }, Modifier.weight(1f), enabled = !vm.busy) { Icon(Icons.Rounded.PlayArrow, null); Spacer(Modifier.width(6.dp)); Text(TR("معاينة", "Vorschau")) }
                }
                Button({ vm.export(q) }, Modifier.weight(1f), enabled = !vm.busy) { Icon(Icons.Rounded.Movie, null); Spacer(Modifier.width(6.dp)); Text(TR("تصدير MP4", "MP4 exportieren")) }
            }
            OutlinedButton({ vm.export(q, safe = true) }, Modifier.fillMaxWidth(), enabled = !vm.busy) {
                Icon(Icons.Rounded.Movie, null); Spacer(Modifier.width(6.dp))
                Text(TR("تصدير آمن (للجوالات الضعيفة)", "Sicherer Export (für schwache Handys)"))
            }
            if (vm.busy || vm.status != null) {
                Card(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        vm.status?.let { Text(it, fontWeight = FontWeight.Medium) }
                        if (vm.progress >= 0f) {
                            LinearProgressIndicator({ vm.progress }, Modifier.fillMaxWidth())
                            Text(TR("${(vm.progress * 100).roundToInt().ar()}٪", "${(vm.progress * 100).roundToInt().ar()} %"), fontSize = 12.sp)
                        }
                        if (vm.exporting) Text(TR("أبقِ التطبيق مفتوحًا حتى ينتهي التصدير.", "Lass die App geöffnet, bis der Export fertig ist."), fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        if (vm.busy) TextButton({ vm.cancel() }) { Text(TR("إلغاء", "Abbrechen")) }
                        vm.result?.let { uri ->
                            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                Button({
                                    val i = Intent(Intent.ACTION_SEND).setType("video/mp4").putExtra(Intent.EXTRA_STREAM, uri)
                                        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                                    ctx.startActivity(Intent.createChooser(i, TR("مشاركة الفيديو", "Video teilen")))
                                }) { Icon(Icons.Rounded.Share, null); Spacer(Modifier.width(6.dp)); Text(TR("مشاركة", "Teilen")) }
                                OutlinedButton({
                                    ctx.startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(uri, "video/mp4").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
                                }) { Text(TR("تشغيل", "Abspielen")) }
                            }
                        }
                    }
                }
            }

            StudioSection(TR("الآيات", "Verse")) {
                OutlinedButton({ pickSurah = true }, Modifier.fillMaxWidth(), enabled = !vm.busy) { Text("${surah.number.ar()}. ${surah.title}") }
                Text(TR("من الآية ${vm.from.ar()} إلى الآية ${vm.to.ar()} (${(vm.to - vm.from + 1).ar()} آية)", "Vers ${vm.from.ar()} bis ${vm.to.ar()} (${(vm.to - vm.from + 1).ar()} Verse)"))
                RangeSlider(
                    value = vm.from.toFloat()..vm.to.toFloat(),
                    onValueChange = { r -> vm.from = r.start.roundToInt(); vm.to = r.endInclusive.roundToInt().coerceAtLeast(vm.from); changed() },
                    valueRange = 1f..count.toFloat(),
                    enabled = !vm.busy,
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Stepper(TR("من", "Von"), vm.from, 1, vm.to, !vm.busy) { vm.from = it; changed() }
                    Stepper(TR("إلى", "Bis"), vm.to, vm.from, count, !vm.busy) { vm.to = it; changed() }
                }
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    AssistChip({ vm.to = vm.from; changed() }, { Text(TR("آية واحدة", "Ein Vers")) }, enabled = !vm.busy)
                    AssistChip({ vm.from = 1; vm.to = count; changed() }, { Text(TR("السورة كاملة", "Ganze Sure")) }, enabled = !vm.busy)
                }
            }

            StudioSection(TR("القارئ", "Rezitator")) {
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Reciters.all.forEach { r ->
                        FilterChip(vm.reciter?.id == r.id, { vm.reciter = r; changed() }, { Text(r.nameAr) }, enabled = !vm.busy)
                    }
                }
            }

            StudioSection(TR("الخلفية", "Hintergrund")) {
                LazyRow(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    items(Backgrounds.size) { i ->
                        val b = Backgrounds[i]
                        val sel = vm.custom == null && vm.bgIndex == i
                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                            Image(
                                painterResource(b.thumb), b.nameAr,
                                Modifier.size(96.dp, 64.dp).clip(RoundedCornerShape(10.dp))
                                    .border(if (sel) 3.dp else 0.dp, MaterialTheme.colorScheme.primary, RoundedCornerShape(10.dp))
                                    .clickable(enabled = !vm.busy) { vm.custom = null; vm.bgIndex = i; vm.setBackground(); vm.result = null },
                                contentScale = ContentScale.Crop,
                            )
                            Text(b.nameAr, fontSize = 12.sp)
                        }
                    }
                    item {
                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                            Box(
                                Modifier.size(96.dp, 64.dp).clip(RoundedCornerShape(10.dp))
                                    .background(MaterialTheme.colorScheme.secondaryContainer)
                                    .border(if (vm.custom != null) 3.dp else 0.dp, MaterialTheme.colorScheme.primary, RoundedCornerShape(10.dp))
                                    .clickable(enabled = !vm.busy) { picker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.VideoOnly)) },
                                contentAlignment = Alignment.Center,
                            ) { Icon(Icons.Rounded.VideoLibrary, null) }
                            Text(TR("من الهاتف", "Vom Handy"), fontSize = 12.sp)
                        }
                    }
                }
            }

            StudioSection(TR("النص", "Text")) {
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf(TR("خط المصحف", "Schriftart"), TR("نسخ", "Naskh")).forEachIndexed { i, t -> FilterChip(vm.style.font == i, { vm.style = vm.style.copy(font = i) }, { Text(t) }) }
                }
                Text(TR("حجم الخط", "Schriftgröße"))
                Slider(vm.style.size, { vm.style = vm.style.copy(size = it) }, valueRange = 0.6f..1.6f)
                Text(TR("اللون", "Farbe"))
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    TextColors.forEach { c ->
                        Box(
                            Modifier.size(36.dp).clip(CircleShape).background(Color(c))
                                .border(if (vm.style.color == c) 3.dp else 1.dp, MaterialTheme.colorScheme.primary, CircleShape)
                                .clickable { vm.style = vm.style.copy(color = c) },
                        )
                    }
                }
                Text(TR("الموضع", "Position"))
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf(TR("أعلى", "Oben"), TR("وسط", "Mitte"), TR("أسفل", "Unten")).forEachIndexed { i, t -> FilterChip(vm.style.position == i, { vm.style = vm.style.copy(position = i) }, { Text(t) }) }
                }
                SwitchRow(TR("ظل للنص", "Textschatten"), vm.style.shadow) { vm.style = vm.style.copy(shadow = it) }
                Text(TR("تعتيم الخلفية", "Hintergrund abdunkeln"))
                Slider(vm.style.dim, { vm.style = vm.style.copy(dim = it) }, valueRange = 0f..0.75f)
            }

            StudioSection(TR("الإخراج", "Ausgabe")) {
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Aspect.entries.forEach { a -> FilterChip(vm.aspect == a, { vm.aspect = a; vm.result = null }, { Text(a.label) }, enabled = !vm.busy) }
                }
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilterChip(!vm.hd, { vm.hd = false }, { Text("720p") }, enabled = !vm.busy)
                    FilterChip(vm.hd, { vm.hd = true }, { Text("1080p") }, enabled = !vm.busy)
                }
            }

            Text(
                TR("مصادر الخلفيات: ", "Hintergrundquellen: ") + Backgrounds.joinToString(" • ") { "${it.nameAr}: ${it.credit}" } + TR(". التلاوات: EveryAyah.com", ". Rezitationen: EveryAyah.com"),
                fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }

    if (pickSurah) {
        AlertDialog(
            onDismissRequest = { pickSurah = false },
            confirmButton = { TextButton({ pickSurah = false }) { Text(TR("إغلاق", "Schließen")) } },
            title = { Text(TR("اختر السورة", "Sure wählen")) },
            text = {
                LazyColumn(Modifier.heightIn(max = 420.dp)) {
                    items(q.surahs) { s ->
                        Text(
                            "${s.number.ar()}. ${s.name}",
                            Modifier.fillMaxWidth().clickable {
                                vm.surah = s.number; vm.from = 1; vm.to = minOf(s.ayahs.size, 7); changed(); pickSurah = false
                            }.padding(vertical = 10.dp),
                        )
                    }
                }
            },
        )
    }
}

@Composable
private fun StudioSection(title: String, content: @Composable ColumnScope.() -> Unit) {
    Card(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(title, color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.Bold)
            content()
        }
    }
}

@Composable
private fun Stepper(label: String, value: Int, min: Int, max: Int, enabled: Boolean, onChange: (Int) -> Unit) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Text(label)
        IconButton({ onChange((value - 1).coerceAtLeast(min)) }, enabled = enabled && value > min) { Icon(Icons.Rounded.Remove, "−") }
        Text(value.ar(), fontWeight = FontWeight.Bold)
        IconButton({ onChange((value + 1).coerceAtMost(max)) }, enabled = enabled && value < max) { Icon(Icons.Rounded.Add, "+") }
    }
}
