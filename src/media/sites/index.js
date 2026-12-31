import { registerAdapter } from "../registry.js";
import { youtubeAdapter } from "./youtube/index.js";
import { genericAdapter } from "./generic/index.js";

registerAdapter(youtubeAdapter);
registerAdapter(genericAdapter); // fallback — selalu terakhir (priority 0)

// Tambah situs baru: buat folder ./nama-situs dengan adapter yang sama bentuknya,
// lalu registerAdapter(namaSitusAdapter) di sini. Engine & UI tidak perlu diubah.