import type React from "react";

export function ControlBlock({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <section className="control-block">
      <div className="control-title">
        {icon}
        <h2>{title}</h2>
      </div>
      {children}
    </section>
  );
}
