// SPDX-License-Identifier: GPL-3.0-only
const options = (values) => values.map(v=>typeof v==='string'?{label:v,value:v}:{label:v[0],value:v[1]});
const choice=(key,label,values,custom=false,required=false)=>({key,label,options:options(values),custom,required});
const text=(key,label,placeholder='',required=false)=>({key,label,custom:true,placeholder,required});
const limit=(key='target')=>choice(key,'Maximum size (KB)',['100','200','500','1000'],true,true);
const format=(key='format',smart=false)=>choice(key,'Output format',smart?[['Automatic','auto'],['JPEG','image/jpeg'],['WebP','image/webp']]:[['JPEG','image/jpeg'],['PNG','image/png'],['WebP','image/webp']]);
const dims=(w='width',h='height',required=true)=>[choice(w,'Width (px)',['600','1080','1920'],true,required),choice(h,'Height (px)',['600','1080','1920'],true,required)];
const pages=text('range','Pages','All, or e.g. 1-3, 5');
const fields={
 'image-ocr':[], 'privacy-review':[], 'verify-download':[text('expectedDigest','Publisher’s SHA-256 code','Paste the 64-character code',true)],
 'smart-prep':[limit(),format('smartFormat',true),...dims('compressWidth','compressHeight',false)],
 'compress-image':[limit(),format()], 'resize-image':[...dims(),format(),choice('fit','Image fit',[['Fit inside','contain'],['Crop','crop'],['Add padding','pad']])],
 'convert-image':[format(),choice('quality','Quality (%)',['70','88','95'],true)],
 'photo-workflow':[limit(),format('smartFormat',true),text('workflowName','Output prefix'),text('watermark','Watermark text')],
 'image-collage':[choice('collageColumns','Columns',['2','3','4'],true),choice('collageCell','Cell size (px)',['400','800','1200'],true)],
 'number-pdf':[pages,choice('numberStart','Start numbering at',['1','2','3'],true),choice('numberSize','Font size',['10','12','14'],true)],
 'crop-image':[choice('aspect','Aspect ratio',['free','1:1','4:3','16:9']),choice('rotation','Rotation',[['None',0],['90°',1],['180°',2],['270°',3]])],
 'split-pdf':[choice('splitMode','Split by',[['Individual pages','pages'],['Fixed size','fixed'],['Ranges','ranges']]),choice('splitSize','Pages per file',['1','2','5'],true),pages],
 'extract-pdf-text':[pages,choice('textMode','Text outputs',[['Combined','combined'],['Per page','separate']])],
 'open-zip':[], 'create-zip':[choice('zipLevel','Compression',[['Fast','1'],['Balanced','3'],['Maximum','9']])],
 'images-to-pdf':[choice('pageSize','Paper size',[['A4','a4'],['Letter','letter']]),choice('orientation','Orientation',[['Auto','auto'],['Portrait','portrait'],['Landscape','landscape']])],
 'merge-pdf':[], 'organize-pdf':[pages,choice('rotation','Rotate selected pages',[['None',0],['90°',90],['180°',180],['270°',270]])],
 'pdf-to-images':[pages,choice('dpi','Resolution (DPI)',['96','120','150','200'],true),format()],
 'compress-pdf':[pages,choice('targetPdfKB','Maximum size (KB)',['200','500','1000','2000'],true),choice('scanDetail','Page detail',['balanced','sharp','small'])],
 'watermark-file':[pages,text('watermark','Watermark text','Enter your text',true),choice('opacity','Opacity (%)',['15','28','50'],true)],
 'remove-image-metadata':[format()], 'rename-files':[text('nameBase','File prefix','document',true),choice('start','Starting number',['1','10','100'],true)],
 'check-file':[choice('maxKB','Maximum size (KB)',['200','500','1000'],true),...dims('checkWidth','checkHeight',false)],
 'document-scanner':[choice('scanMode','Scan mode',[['Document','document'],['Book spread','book'],['Receipt','receipt']]),choice('scanFilter','Filter',[['Auto Enhance','auto'],['Color','color'],['Grayscale','grayscale'],['High-Contrast B&W','bw']])],
 'id-card-scanner':[choice('idCardType','Card format',[['ID-1 / CNIC','id1'],['Passport','passport']]),choice('idLayout','Page layout',[['Vertical','vertical'],['Side-by-side','side-by-side']])],
 'searchable-pdf':[choice('scanFilter','Page cleanup',[['Keep original','original'],['Auto Enhance','auto'],['High-Contrast B&W','bw']])],
 'sign-stamp-pdf':[choice('stampPreset','Stamp badge',[['None','none'],['Approved','approved'],['Verified','verified'],['Confidential','confidential']])],
 'pdf-lock':[text('lockPassword','Document password','Enter password',true)]
};
export function pollFields(slug,settings){
  return (fields[slug]||[]).map(field=>({...field, options:field.options?.map(o=>({...o}))}));
}
