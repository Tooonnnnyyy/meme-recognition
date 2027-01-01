import { readPhoto } from './job.js'

onmessage = ({ data: { frames, given } }) => { try { readPhoto(frames, (news, move = []) => postMessage(news, move), given) } catch (error) { postMessage({ failed: String(error) }) } }
