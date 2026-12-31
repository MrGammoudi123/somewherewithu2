"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import Bedroom from "@/m010/bedroom/Bedroom";
import { ServerLink } from "@/m010/bedroom/link";

export default function Standalone() {
  const [link] = useState(() => new ServerLink());
  const router = useRouter();
  return <Bedroom link={link} onClose={() => router.push("/")} />;
}
