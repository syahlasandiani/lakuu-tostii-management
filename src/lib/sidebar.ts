// Sidebar laptop bisa dikecilkan sampai hanya ikon menu. Pilihannya diingat di browser
// (localStorage), lalu ditandai sebagai atribut data-sidebar pada <html>.
export const SIDEBAR_STORAGE_KEY = "sidebar";

// Dijalankan di <head> sebelum halaman tampil, supaya sidebar tidak sempat tampil lebar lalu
// mengecil (berkedip) saat halaman dimuat ulang.
export const sidebarInitScript = `try{if(localStorage.getItem("${SIDEBAR_STORAGE_KEY}")==="collapsed")document.documentElement.dataset.sidebar="collapsed"}catch(e){}`;
