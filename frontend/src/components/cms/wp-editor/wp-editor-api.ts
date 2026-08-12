import { adminCreate, adminPreview, adminShow, adminUpdate } from "@/lib/cms-admin-client";
import { decodeBasicHtmlEntities, stripHtml } from "@/lib/cms-mappers";

import type { WpContentType, WpEditorDocument, WpStatus } from "@/components/cms/wp-editor/wp-editor-types";
import type { AdminPost, AdminPostFormData, AdminResourceResponse } from "@/lib/cms-admin-types";

export function wpEditorResource(type: WpContentType): "admin/posts" | "admin/pages" {
  return type === "post" ? "admin/posts" : "admin/pages";
}

export function createEmptyWpDocument(type: WpContentType): WpEditorDocument {
  return {
    type,
    title: "",
    slug: "",
    excerpt: "",
    contentHtml: "",
    status: "draft",
    publishedAt: null,
    typeCategory: type === "post" ? "berita" : "",
    categories: [],
    tags: [],
    featuredImagePath: null,
    videoUrl: null,
  };
}

function normalizeStatus(status?: string): WpStatus {
  if (status === "published" || status === "scheduled") return status;
  return "draft";
}

function unwrapAdminPost(response: AdminPost | AdminResourceResponse<AdminPost>): AdminPost {
  if ("data" in response && response.data) return response.data;
  return response as AdminPost;
}

export function mapAdminPostToWpDocument(type: WpContentType, post: AdminPost): WpEditorDocument {
  return {
    id: post.id,
    type,
    title: post.title ?? "",
    slug: post.slug ?? "",
    excerpt: decodeBasicHtmlEntities(stripHtml(post.excerpt)),
    contentHtml: post.content ?? "",
    status: normalizeStatus(post.status),
    publishedAt: post.published_at,
    typeCategory: post.type_category ?? (type === "post" ? "berita" : ""),
    categories: post.categories ?? [],
    tags: post.tags ?? [],
    featuredImagePath: post.featured_image_path,
    videoUrl: post.video_url,
  };
}

export function mapWpDocumentToPayload(doc: WpEditorDocument): AdminPostFormData {
  const payload: AdminPostFormData = {
    title: doc.title.trim() || "Tanpa Judul",
    slug: doc.slug.trim() || undefined,
    excerpt: doc.excerpt.trim() || undefined,
    content: doc.contentHtml,
    type_category: doc.type === "post" ? doc.typeCategory || "berita" : undefined,
    categories: doc.type === "post" ? doc.categories : undefined,
    tags: doc.type === "post" ? doc.tags : undefined,
    status: doc.status,
    featured_image_path: doc.type === "post" ? doc.featuredImagePath : undefined,
    video_url: doc.type === "post" ? doc.videoUrl || undefined : undefined,
  };

  if (doc.status === "scheduled") {
    payload.published_at = doc.publishedAt;
  } else if (doc.status === "published") {
    payload.published_at = doc.publishedAt ?? undefined;
  } else {
    payload.published_at = null;
  }

  return payload;
}

export async function loadWpEditorDocument(type: WpContentType, id: number): Promise<WpEditorDocument> {
  const response = await adminShow<AdminPost | AdminResourceResponse<AdminPost>>(wpEditorResource(type), id);
  return mapAdminPostToWpDocument(type, unwrapAdminPost(response));
}

export async function saveWpEditorDocument(doc: WpEditorDocument): Promise<WpEditorDocument> {
  const payload = mapWpDocumentToPayload(doc);
  const response = doc.id
    ? await adminUpdate<AdminPost | AdminResourceResponse<AdminPost>>(wpEditorResource(doc.type), doc.id, payload)
    : await adminCreate<AdminPost | AdminResourceResponse<AdminPost>>(wpEditorResource(doc.type), payload);
  return mapAdminPostToWpDocument(doc.type, unwrapAdminPost(response));
}

export async function previewWpEditorDocument(doc: WpEditorDocument): Promise<string> {
  if (!doc.id) throw new Error("Simpan draft sebelum preview.");
  const response = await adminPreview(wpEditorResource(doc.type), doc.id);
  return response.preview_url;
}
