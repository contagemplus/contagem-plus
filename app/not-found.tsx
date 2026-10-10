
import Link from 'next/link'
 
export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center">
      <h2>Página não encontrada</h2>
      <p>A página que você tentou acessar não existe.</p>
      <Link href="/">
        Voltar para a página inicial
      </Link>
    </div>
  )
}
