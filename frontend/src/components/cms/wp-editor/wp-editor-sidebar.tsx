"use client";

import { DocumentSettings } from "@/components/cms/wp-editor/sidebar/document-settings";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import type { WpEditorDocument } from "@/components/cms/wp-editor/wp-editor-types";

export function WpEditorSidebar({ document, onChange, onSlugChange }: { document: WpEditorDocument; onChange: (patch: Partial<WpEditorDocument>) => void; onSlugChange: (slug: string) => void }) {
  return (
    <aside className="hidden h-[calc(100vh-57px)] w-80 shrink-0 overflow-y-auto border-l bg-white lg:block">
      <Tabs defaultValue="document" className="w-full">
        <TabsList className="m-3 grid w-[calc(100%-1.5rem)] grid-cols-2">
          <TabsTrigger value="document">{document.type === "post" ? "Post" : "Page"}</TabsTrigger>
          <TabsTrigger value="block">Block</TabsTrigger>
        </TabsList>
        <TabsContent value="document" className="m-0">
          <DocumentSettings document={document} onChange={onChange} onSlugChange={onSlugChange} />
        </TabsContent>
        <TabsContent value="block" className="m-0 p-4 text-sm text-slate-500">
          Pilih block untuk pengaturan block. MVP saat ini fokus document settings.
        </TabsContent>
      </Tabs>
    </aside>
  );
}
