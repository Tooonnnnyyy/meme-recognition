import { readPhoto } from './job.js'

onmessage = ({ data }) => { try { readPhoto(data, (news, move = []) => postMessage(news, move)) } catch (error) { postMessage({ failed: String(error) }) } }
