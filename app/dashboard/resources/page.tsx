"use client";

import { motion } from "framer-motion";
import {  Upload, Download, Search, Star, FileText, File, Image } from "lucide-react";
import { SEU_DEPARTMENTS } from "@/lib/constants";
import { useState, useEffect } from "react";
import { getResources, downloadResource } from "./actions";

interface Resource {
  id: string;
  title: string;
  description: string;
  course: string;
  type: string;
  url: string;
  size: string;
  downloads: number;
  rating: number;
  author: string;
  uploadedAt: string;
}

function getFileIcon(type: string) {
  const t = type.toLowerCase();
  if (t.includes("pdf")) return <FileText className="w-5 h-5 text-danger" />;
  if (t.includes("ppt") || t.includes("doc")) return <File className="w-5 h-5 text-warning" />;
  if (t.includes("image") || t.includes("png") || t.includes("jpg")) return <Image aria-label="Resource Thumbnail" className="w-5 h-5 text-info" />;
  return <File className="w-5 h-5 text-text-muted" />;
}

export default function ResourcesPage() {
  const [search, setSearch] = useState("");
  const [dept, setDept] = useState("all");
  const [resources, setResources] = useState<Resource[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const fetchResources = () => {
    getResources().then((res) => {
      if (res.data) setResources(res.data);
      setIsLoading(false);
    });
  };

  useEffect(() => {
    fetchResources();
  }, []);

  const handleDownload = async (id: string, url: string) => {
    window.open(url, "_blank");
    // Increment download count in background
    await downloadResource(id);
    fetchResources();
  };

  const filtered = resources.filter((r) => {
    const matchSearch = search === "" || r.title.toLowerCase().includes(search.toLowerCase());
    // Since we don't return department currently, skip dept filter for now or implement client side
    return matchSearch;
  });

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Resource Library</h1>
          <p className="text-text-secondary text-sm mt-1">Notes, past papers, slides shared by students</p>
        </div>
        <button className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-primary-light to-primary text-white text-sm font-medium hover:shadow-lg hover:shadow-primary/25 transition-all hover:-translate-y-0.5" onClick={() => alert("File uploading is coming soon!")}>
          <Upload className="w-4 h-4" />
          Upload
        </button>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
          <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search resources..." className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-primary-light transition-all" />
        </div>
        <select value={dept} onChange={(e) => setDept(e.target.value)} className="px-4 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary focus:outline-none focus:border-primary-light transition-all">
          <option value="all">All Departments</option>
          {SEU_DEPARTMENTS.map((d) => <option key={d.code} value={d.code}>{d.code}</option>)}
        </select>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center p-12">
          <div className="w-8 h-8 border-4 border-accent border-t-transparent rounded-full animate-spin"></div>
        </div>
      ) : (
      <div className="space-y-3">
        {filtered.map((resource, i) => (
          <motion.div key={resource.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="glass-card p-4 flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-bg-card border border-border flex items-center justify-center flex-shrink-0">
              {getFileIcon(resource.type)}
            </div>
            <div className="flex-1 min-w-0">
              <h3 className="font-semibold text-sm truncate">{resource.title}</h3>
              <div className="flex items-center gap-3 mt-1 text-xs text-text-muted">
                <span className="px-2 py-0.5 rounded-md bg-primary/15 text-primary-light font-medium">{resource.course}</span>
                <span className="uppercase">{resource.type}</span>
                <span className="flex items-center gap-0.5"><Star className="w-3 h-3 fill-accent text-accent" />{resource.rating.toFixed(1)}</span>
                <span className="flex items-center gap-0.5"><Download className="w-3 h-3" />{resource.downloads}</span>
              </div>
            </div>
            <button 
              onClick={() => handleDownload(resource.id, resource.url)}
              className="p-2.5 rounded-xl bg-bg-card border border-border hover:border-primary-light hover:bg-primary/10 text-text-muted hover:text-primary-light transition-all flex-shrink-0"
            >
              <Download className="w-4 h-4" />
            </button>
          </motion.div>
        ))}
        {filtered.length === 0 && (
          <div className="text-center p-8 text-text-muted text-sm">
            No resources found.
          </div>
        )}
      </div>
      )}
    </div>
  );
}

