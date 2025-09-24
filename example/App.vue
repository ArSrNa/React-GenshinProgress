<style scoped lang="scss">
@import url("./index.scss");
</style>
<script setup lang="ts">
import { ref, reactive, computed, onMounted, onUnmounted } from 'vue';
import { LTCPlayer, LTCToolkit, type TimeCode } from '../dist/index.js';
import moment from 'moment';


function padZero(num: number): string {
    return num.toString().padStart(2, '0');
}

const form = reactive({
  frameRate: 30,
  sampleRate: 44100,
  durationSeconds: 20,
  startTime: {
    hours: 1,
    minutes: 0,
    seconds: 0,
    frames: 0
  },
});

const maxFrames = ref(30);
const isPlaying = ref(false);
const currentPlayTime = ref(0);
const statusMessage = ref('就绪');

/**时间码加帧 */
function addFrames(time: TimeCode, framesToAdd: number, rate: number): TimeCode {
  const totalStartFrames = ((time.hours * 3600) + (time.minutes * 60) + time.seconds) * rate + time.frames;
  let total = totalStartFrames + framesToAdd;
  if (total < 0) total = 0;
  const frames = total % rate;
  const totalSeconds = Math.floor(total / rate);
  const seconds = totalSeconds % 60;
  const totalMinutes = Math.floor(totalSeconds / 60);
  const minutes = totalMinutes % 60;
  const hours = Math.floor(totalMinutes / 60) % 24;
  return { hours, minutes, seconds, frames };
}

/** 格式化当前播放时间 SMPTE时间码*/
const formattedCurrentTime = computed(() => {
  const { startTime, frameRate } = form;
  // if (!isPlaying.value) return "";
  const framesElapsed = Math.floor(currentPlayTime.value * frameRate);
  const tc = addFrames(startTime, framesElapsed, frameRate);
  return `${padZero(tc.hours)}:${padZero(tc.minutes)}:${padZero(tc.seconds)}:${padZero(tc.frames)}`;
});

// 当帧速率变化时更新最大帧数
function updateMaxFrames() {
  maxFrames.value = form.frameRate - 1;
  // 确保当前帧数值有效
  if (form.startTime.frames > maxFrames.value) {
    form.startTime.frames = maxFrames.value;
  }
}

// 初始化LTC工具和播放器
let ltcToolkit: LTCToolkit;
let ltcPlayer: LTCPlayer;

onMounted(() => {
  ltcToolkit = new LTCToolkit(form.frameRate, form.sampleRate);
  ltcPlayer = new LTCPlayer();
  updateMaxFrames();
});

onUnmounted(() => {
  if (ltcPlayer) {
    ltcPlayer.stop();
  }
});

// 播放处理函数
function handlePlay() {
  const { startTime, durationSeconds, frameRate, sampleRate } = form;
  // 验证输入
  if (
    startTime.hours < 0 || startTime.hours > 23 ||
    startTime.minutes < 0 || startTime.minutes > 59 ||
    startTime.seconds < 0 || startTime.seconds > 59 ||
    startTime.frames < 0 || startTime.frames > maxFrames.value ||
    durationSeconds < 1 || durationSeconds > 60
  ) {
    statusMessage.value = "输入参数无效，请检查时间码设置";
    return;
  }

  try {
    // 更新工具类参数
    ltcToolkit = new LTCToolkit(frameRate, sampleRate);

    // 计算总帧数
    const durationFrames = durationSeconds * frameRate;

    // 开始播放
    const success = ltcPlayer.generateAndPlay(
      ltcToolkit,
      startTime,
      durationFrames,
      (time) => {
        currentPlayTime.value = time;
      },
      0.1
    );

    if (success) {
      isPlaying.value = true;
      statusMessage.value = `正在播放LTC: 从 ${formattedStartTime.value} 开始，持续 ${durationSeconds} 秒`;
    } else {
      statusMessage.value = "播放失败，可能需要用户交互才能播放音频";
    }
  } catch (error) {
    statusMessage.value = `错误: ${(error as Error).message}`;
    console.error(error);
  }
}

// 停止处理函数
function handleStop() {
  if (ltcPlayer) {
    ltcPlayer.stop();
  }

  isPlaying.value = false;
  statusMessage.value = "已停止";
  currentPlayTime.value = 0;
}

// 格式化起始时间
const formattedStartTime = computed(() => {
  const { startTime } = form;
  // 使用 moment 格式化时间码（不包括帧，帧数单独拼接）
  const momentTime = moment({ hour: startTime.hours, minute: startTime.minutes, second: startTime.seconds });
  return `${momentTime.format('HH:mm:ss')}:${padZero(startTime.frames)}`;
});
</script>

<style scoped lang="scss">
@import url("./index.scss");
</style>

<template>
  <h1>LTC Generator</h1>

  <el-form :model="form">
    <el-form-item label="帧率">
      <el-select v-model="form.frameRate" @change="updateMaxFrames">
        <el-option value="24" label="24fps" />
        <el-option value="25" label="25fps (PAL)" />
        <el-option value="30" label="30fps (NTSC)" />
        <el-option value="60" label="60fps" />
      </el-select>
    </el-form-item>

    <el-form-item label="采样率">
      <el-select v-model="form.sampleRate">
        <el-option value="44100" label="44.1kHz" />
        <el-option value="48000" label="48kHz" />
      </el-select>
    </el-form-item>

    <el-form-item label="起始时间码">
      <div class="timecode-input-container">
        <el-input-number controls-position="right" v-model="form.startTime.hours" :min="0" :max="23" placeholder="时" />
        <span>:</span>
        <el-input-number controls-position="right" v-model="form.startTime.minutes" :min="0" :max="59"
          placeholder="分" />
        <span>:</span>
        <el-input-number controls-position="right" v-model="form.startTime.seconds" :min="0" :max="59"
          placeholder="秒" />
        <span>:</span>
        <el-input-number controls-position="right" v-model="form.startTime.frames" :max="maxFrames" :min="0"
          placeholder="帧" />
      </div>
    </el-form-item>


    <el-form-item label="持续时间 (秒)">
      <el-input-number v-model="form.durationSeconds" :min="1" :max="60" placeholder="秒" />
    </el-form-item>

  </el-form>

  <div>
    <el-button @click="handlePlay" :disabled="isPlaying">播放</el-button>
    <el-button @click="handleStop" :disabled="!isPlaying">停止</el-button>
  </div>

  <div class="status-container">
    <el-alert :closable="false" title="状态" type="primary">{{ statusMessage }}</el-alert>
    <div class="timecode" :style="{
      color: isPlaying ? 'green' : 'gray'
    }">{{ formattedCurrentTime }}</div>
  </div>

    <div class="footer">
        Powered by Ar-Sr-Na<br />用Vue单纯是创建工程的时候点错了也懒得删了，我更习惯React
    </div>
</template>
