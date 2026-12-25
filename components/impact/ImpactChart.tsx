"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { CategoryImpact } from "@/lib/impact";

export function ImpactChart({ data }: { data: CategoryImpact[] }) {
  if (data.length === 0) {
    return <p className="text-sm text-slate-600">No category activity for these filters.</p>;
  }
  return (
    <div className="h-72 w-full" aria-label="Impact by category chart">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 8, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="categoryName" tick={{ fontSize: 12 }} />
          <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
          <Tooltip />
          <Bar dataKey="completedTransactions" fill="#047857" name="Shared transactions" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
