export default function FormError({ err }: { err: string }) {
  return err ? <p className="text-[13px] text-[#dc2626]" role="alert">{err}</p> : null
}
