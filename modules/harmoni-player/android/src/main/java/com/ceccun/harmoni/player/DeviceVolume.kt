package com.ceccun.harmoni.player

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.media.AudioManager
import android.os.Build
import androidx.core.content.ContextCompat
import kotlin.math.roundToInt

/**
 * This phone's volume as Harmoni Link sees it: the phone's media volume, the one
 * its volume keys change. A remote turning the phone down turns that down, so the
 * keys turn it back up (and the remote's slider follows them). The player's own
 * volume stays at full, so nothing is left quiet once the remote has gone.
 *
 * Where Android doesn't let apps change the volume (AudioManager.isVolumeFixed:
 * some TV boxes and the like) it's the player's own volume instead, kept in
 * memory only, so a restart is back at full.
 *
 * Main thread, apart from [read].
 */
object DeviceVolume {
  data class Level(val volume: Double, val muted: Boolean)

  private const val STREAM = AudioManager.STREAM_MUSIC

  // AudioManager.VOLUME_CHANGED_ACTION and STREAM_MUTE_CHANGED_ACTION: hidden, but
  // sent on every change (Media3's StreamVolumeManager listens for the first one too).
  private const val VOLUME_CHANGED = "android.media.VOLUME_CHANGED_ACTION"
  private const val MUTE_CHANGED = "android.media.STREAM_MUTE_CHANGED_ACTION"

  // Fixed-volume devices only: the player's own volume, and whether it's muted.
  @Volatile private var gain = 1.0
  @Volatile private var gainMuted = false

  /** What the player's own volume should be: full, unless this device's volume is fixed. */
  val playerVolume: Float get() = if (gainMuted) 0f else gain.toFloat()

  /** Puts [playerVolume] on the player (fixed-volume devices only). */
  @Volatile var onPlayerVolume: (() -> Unit)? = null

  // The volume before it was muted, reported while it's muted: the web keeps its slider where
  // it was and shows it muted, and unmuting from there brings that volume back.
  @Volatile private var audible = 1.0
  private var last: Level? = null
  private var onChange: ((Level) -> Unit)? = null
  private var receiver: BroadcastReceiver? = null

  private fun audio(): AudioManager? = Core.app.getSystemService(AudioManager::class.java)?.takeUnless { it.isVolumeFixed }
  private fun minIndex(am: AudioManager) = if (Build.VERSION.SDK_INT >= 28) am.getStreamMinVolume(STREAM) else 0

  /** The step on the phone's volume scale for 0..1, never silent unless it's 0. */
  private fun indexFor(am: AudioManager, volume: Double): Int {
    val min = minIndex(am)
    val max = am.getStreamMaxVolume(STREAM)
    val index = (min + (volume * (max - min)).roundToInt()).coerceIn(min, max)
    return if (volume > 0 && index == 0 && max > 0) 1 else index
  }

  fun read(): Level {
    val am = audio() ?: return Level(gain, gainMuted)
    val min = minIndex(am)
    val max = am.getStreamMaxVolume(STREAM)
    // Muted reads as 0 (Android's convention), and so does turning it all the way down, which mutes it too.
    val muted = am.isStreamMute(STREAM)
    val index = am.getStreamVolume(STREAM)
    val v = if (max > min) ((index - min).toDouble() / (max - min)).coerceIn(0.0, 1.0) else 1.0
    val volume = (v * 1000).roundToInt() / 1000.0
    if (!muted && volume > 0) audible = volume
    return Level(if (muted) audible else volume, muted)
  }

  /** Sets the volume (0..1), unmuting it as moving a slider does. */
  fun set(volume: Double) {
    val v = volume.coerceIn(0.0, 1.0)
    val am = audio()
    if (am == null) {
      gain = v
      gainMuted = false
      onPlayerVolume?.invoke()
    } else {
      // A slider dragged to the bottom reads as muted at 0, not muted at where it was.
      if (v == 0.0) audible = 0.0
      runCatching {
        // Setting a volume unmutes (AudioService does too, on most versions); 0 mutes.
        if (v > 0 && am.isStreamMute(STREAM)) am.adjustStreamVolume(STREAM, AudioManager.ADJUST_UNMUTE, 0)
        am.setStreamVolume(STREAM, indexFor(am, v), 0)
      }
    }
    changed()
  }

  fun setMuted(muted: Boolean) {
    val am = audio()
    if (am == null) {
      gainMuted = muted
      onPlayerVolume?.invoke()
    } else if (muted) {
      read() // remember where it was
      runCatching { am.adjustStreamVolume(STREAM, AudioManager.ADJUST_MUTE, 0) }
    } else {
      runCatching {
        am.adjustStreamVolume(STREAM, AudioManager.ADJUST_UNMUTE, 0)
        // Muted by turning it all the way down (keys, or a slider at 0): unmuting alone
        // leaves it at 0, so bring back the volume it had before.
        if (am.getStreamVolume(STREAM) == 0 && audible > 0) am.setStreamVolume(STREAM, indexFor(am, audible), 0)
      }
    }
    changed()
  }

  /**
   * Calls [listener] whenever the volume changes, whoever changed it (the keys, a
   * remote, another app, headphones going in), and once now.
   */
  fun watch(listener: (Level) -> Unit) {
    onChange = listener
    last = null
    if (receiver == null) {
      val r = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) = changed()
      }
      val filter = IntentFilter().apply {
        addAction(VOLUME_CHANGED)
        addAction(MUTE_CHANGED)
      }
      // Exported: Android sends these. Another app sending one only makes us look again.
      runCatching { ContextCompat.registerReceiver(Core.app, r, filter, ContextCompat.RECEIVER_EXPORTED) }
        .onSuccess { receiver = r }
    }
    changed()
  }

  fun unwatch() {
    onChange = null
    receiver?.let { runCatching { Core.app.unregisterReceiver(it) } }
    receiver = null
  }

  private fun changed() {
    val l = runCatching { read() }.getOrNull() ?: return
    if (l == last) return
    last = l
    onChange?.invoke(l)
  }
}
