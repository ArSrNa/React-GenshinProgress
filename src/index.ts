import { Encoder } from "./encoder";
import { Frame } from "./frame";

// 定义时间码类型
export interface TimeCode {
    /**小时 */
    hours: number;
    /**分钟 */
    minutes: number;
    /**秒 */
    seconds: number;
    /**帧 */
    frames: number;
}

// LTC工具类
export class LTCToolkit {
    private frameRate: number;
    private sampleRate: number;

    /**
     * 
     * @param frameRate 每秒帧率
     * @param sampleRate 采样率
     */
    constructor(frameRate: number = 30, sampleRate: number = 44100) {
        this.frameRate = frameRate;
        this.sampleRate = sampleRate;
    }

    /**
     * @description 使用标准LTC编码器生成音频
     * @param start 开始时间码
     * @param durationFrames 结束时间帧
     * @param amplitude 振幅（声音大小）
     */
    generateLTCAudio(start: TimeCode, durationFrames: number, amplitude: number = 0.1) {
        const encoder = new Encoder(this.sampleRate);
        const samplesPerFrameApprox = Math.floor(this.sampleRate / this.frameRate);
        let audioBuffer = new Float32Array(samplesPerFrameApprox * durationFrames);
        let sampleIndex = 0;

        for (let i = 0; i < durationFrames; i++) {
            // 计算当前帧时间
            let hours = start.hours;
            let minutes = start.minutes;
            let seconds = start.seconds;
            let frames = start.frames + i;

            if (frames >= this.frameRate) {
                const addSeconds = Math.floor(frames / this.frameRate);
                seconds += addSeconds;
                frames = frames % this.frameRate;
            }
            if (seconds >= 60) {
                const addMinutes = Math.floor(seconds / 60);
                minutes += addMinutes;
                seconds = seconds % 60;
            }
            if (minutes >= 60) {
                const addHours = Math.floor(minutes / 60);
                hours += addHours;
                minutes = minutes % 60;
            }
            hours = hours % 24;

            try {
                const frame = new Frame(this.frameRate);
                frame.hours = hours;
                frame.minutes = minutes;
                frame.seconds = seconds;
                frame.frames = frames;
                // Color frame bit: alternate on 25/30fps
                frame.colorframe = (this.frameRate === 25 || this.frameRate === 30) ? ((frames & 1) === 1) : false;
                // Drop-frame not used here
                frame.dropframe = false;

                const int8Samples = encoder.encode(frame);
                const floatSamples = new Float32Array(int8Samples.length);
                for (let s = 0; s < int8Samples.length; s++) {
                    floatSamples[s] = (int8Samples[s] / 127) * amplitude;
                }

                if (sampleIndex + floatSamples.length > audioBuffer.length) {
                    const newBuffer = new Float32Array(sampleIndex + floatSamples.length);
                    newBuffer.set(audioBuffer);
                    audioBuffer = newBuffer;
                }
                audioBuffer.set(floatSamples, sampleIndex);
                sampleIndex += floatSamples.length;
            } catch (error) {
                console.error(`生成第${i}帧时出错:`, error);
                const silenceLen = Math.floor(this.sampleRate / this.frameRate);
                const silence = new Float32Array(silenceLen).fill(0);
                if (sampleIndex + silence.length > audioBuffer.length) {
                    const newBuffer = new Float32Array(sampleIndex + silence.length);
                    newBuffer.set(audioBuffer);
                    audioBuffer = newBuffer;
                }
                audioBuffer.set(silence, sampleIndex);
                sampleIndex += silence.length;
            }
        }

        return audioBuffer.slice(0, sampleIndex);
    }

    get FrameRate() {
        return this.frameRate;
    }

    get SampleRate() {
        return this.sampleRate;
    }

}

// LTC播放器类
export class LTCPlayer {
    private audioContext: AudioContext | null = null;
    private bufferSource: AudioBufferSourceNode | null = null;
    private isPlaying: boolean = false;
    private startTime: number = 0;
    private totalDuration: number = 0;
    private currentTimeCallback?: (time: number) => void;
    private animationFrameId: number = 0;

    /**
     * @description 初始化WebAudio API
     */
    initAudioContext(): void {
        if (!this.audioContext) {
            const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
            this.audioContext = new AudioContext();
        }

        if (this.audioContext.state === "suspended") {
            this.audioContext.resume();
        }
    }

    /**
     * @description 播放
     * @param samples 采样
     * @param sampleRate 采样率
     * @param totalDuration 持续时长
     * @param timeUpdateCallback 在播放时更新时间的回调函数
     * @returns 
     */
    play(
        samples: Float32Array<ArrayBuffer>,
        sampleRate: number,
        totalDuration: number,
        timeUpdateCallback?: (time: number) => void
    ): boolean {
        try {
            this.initAudioContext();

            if (!this.audioContext) {
                throw new Error("无法初始化AudioContext");
            }

            this.stop();

            // 存储总时长和回调函数
            this.totalDuration = totalDuration;
            this.currentTimeCallback = timeUpdateCallback;

            // 创建音频缓冲区
            const audioBuffer = this.audioContext.createBuffer(1, samples.length, sampleRate);
            audioBuffer.copyToChannel(samples, 0);

            // 创建音频源并连接到输出
            this.bufferSource = this.audioContext.createBufferSource();
            this.bufferSource.buffer = audioBuffer;
            this.bufferSource.connect(this.audioContext.destination);
            // 记录开始时间
            this.startTime = this.audioContext.currentTime;
            this.isPlaying = true;

            // 开始播放
            this.bufferSource.start();

            // 监听播放结束
            this.bufferSource.onended = () => {
                this.stop();
            };

            // 启动时间更新
            this.startTimeUpdates();

            return true;
        } catch (error) {
            console.error("播放LTC时出错:", error);
            this.isPlaying = false;
            return false;
        }
    }

    private startTimeUpdates(): void {
        if (!this.audioContext || !this.isPlaying) return;

        const update = () => {
            if (!this.isPlaying || !this.audioContext) return;

            const currentTime = this.audioContext.currentTime - this.startTime;
            if (this.currentTimeCallback) {
                this.currentTimeCallback(currentTime);
            }

            if (currentTime < this.totalDuration) {
                this.animationFrameId = requestAnimationFrame(update);
            }
        };

        this.animationFrameId = requestAnimationFrame(update);
    }

    /**
     * @description 停止播放
     */
    stop(): void {
        if (this.bufferSource && this.isPlaying) {
            this.bufferSource.stop();
            this.bufferSource.disconnect();
        }

        cancelAnimationFrame(this.animationFrameId);
        this.bufferSource = null;
        this.isPlaying = false;
        this.currentTimeCallback = undefined;
    }

    /**
     * @description播放状态
     */
    isPlayingStatus(): boolean {
        return this.isPlaying;
    }

    /**
     * @description 自动生成并播放
     * @param ltcToolkit ltcToolKit对象
     * @param startTime 开始时间码
     * @param durationFrames 持续帧
     * @param timeUpdateCallback 当播放时更新时间的回调函数
     * @param amplitude 振幅
     * @returns 
     */
    generateAndPlay(
        ltcToolkit: LTCToolkit,
        startTime: TimeCode,
        durationFrames: number,
        timeUpdateCallback?: (time: number) => void,
        amplitude?: number
    ): boolean {
        try {
            // 使用实际 AudioContext 采样率生成，避免播放时重采样失真
            this.initAudioContext();
            if (!this.audioContext) throw new Error("无法初始化AudioContext");
            const actualRate = this.audioContext.sampleRate;

            // 复用帧率，但用实际采样率重建工具类
            const toolkitWithActualRate = new LTCToolkit(ltcToolkit.FrameRate, actualRate);
            const samples = toolkitWithActualRate.generateLTCAudio(startTime, durationFrames, amplitude);
            const totalDuration = durationFrames / toolkitWithActualRate.FrameRate;
            return this.play(samples, actualRate, totalDuration, timeUpdateCallback);
        } catch (error) {
            console.error("生成并播放LTC时出错:", error);
            return false;
        }
    }
}