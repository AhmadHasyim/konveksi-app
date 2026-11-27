import type { Metadata } from "next";
import { PageContainer, PageHeader } from "@/components/shared/page-header";
import { PrintButton } from "@/components/shared/print-button";
import { ModuleGuideView } from "@/features/guide/module-guide-view";

export const metadata: Metadata = { title: "Panduan Modul" };

export default function PanduanPage() {
  return (
    <PageContainer>
      <PageHeader
        title="Panduan Modul"
        description="Belajar tiap menu langkah demi langkah — dari master data, transaksi, sampai laporan. Tandai modul yang sudah dipelajari; bisa dicetak untuk dibagikan."
        actions={<PrintButton />}
      />
      <ModuleGuideView />
    </PageContainer>
  );
}
