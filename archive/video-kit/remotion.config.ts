// Render settings of the clients' videos (H.264, good quality for Reels, TikTok, Shorts, Instagram, YouTube).
import { Config } from '@remotion/cli/config';

Config.setVideoImageFormat('jpeg');
Config.setJpegQuality(92);
Config.setCodec('h264');
Config.setCrf(20);
Config.setPixelFormat('yuv420p');
Config.setOverwriteOutput(true);
// 3D scenes (Diamant): draw with the graphics card instead of the slow software renderer
Config.setChromiumOpenGlRenderer('angle');
