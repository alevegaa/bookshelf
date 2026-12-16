export function ReaderProgress({progress,visible}:{progress:number;visible:boolean}){
  return <div className={'reader-progress-float'+(visible?' visible':'')} role="progressbar" aria-label="Progreso de lectura" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
    <span className="reader-track"><i style={{width:progress+'%'}}/></span><strong>{progress}%</strong>
  </div>
}
