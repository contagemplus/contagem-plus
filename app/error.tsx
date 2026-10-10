"use client";
import { useEffect } from "react";
import { ErrorState } from "@/components/design-system";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center p-4">
      <ErrorState 
        title="Ocorreu um erro inesperado"
        description="Algo deu errado durante o processamento desta página. Nossa equipe já foi notificada."
        onRetry={() => reset()}
      />
    </div>
  );
}
