import { redirect } from "next/navigation";

// Alamat lama menu Waste: pencatatan barang terbuang outlet sekarang tab di Rekap Stok.
export default function OldOutletWastePage() {
  redirect("/outlet/counts/waste");
}
