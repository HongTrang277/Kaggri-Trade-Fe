import { CommonModule, isPlatformBrowser } from '@angular/common';
import { Component, PLATFORM_ID, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { AssistantApiService, AssistantCard, AssistantConversation, AssistantMessage } from '../../../core/services/assistant-api.service';
import { environment } from '../../../../environments/environment';

const fieldLabels: Record<string,string> = {
  name:'Mặt hàng', vendor:'Nhà cung cấp', customer:'Khách hàng', products:'Sản phẩm', code:'Mã mặt hàng',
  unit:'Đơn vị', unitPriceVnd:'Đơn giá', moq:'Số lượng tối thiểu', available:'Tồn khả dụng',
  grade:'Phẩm cấp', origin:'Xuất xứ', estimatedGoodsVnd:'Tiền hàng', eligible:'Đủ điều kiện',
  quantity:'Số lượng', mode:'Phương thức', supported:'Hỗ trợ', supportedModes:'Phương thức hỗ trợ',
  receiptDepositMinBps:'Mức cọc tối thiểu', partialMinUpfrontBps:'Mức trả trước tối thiểu',
  partialMaxTermDays:'Kỳ hạn mua chịu một phần (ngày)', fullMaxTermDays:'Kỳ hạn mua chịu toàn bộ (ngày)',
  requiresCreditApproval:'Cần duyệt hạn mức',
  blockedReasons:'Lý do', availableCreditVnd:'Hạn mức còn lại', creditLimitVnd:'Hạn mức đã cấp',
  payNowVnd:'Trả ngay', remainingGoodsVnd:'Còn lại', termDays:'Kỳ hạn (ngày)', upfrontPercent:'Trả trước (%)',
  week:'Tuần', status:'Trạng thái', paymentStatus:'Thanh toán', dueStatus:'Tình trạng khoản nợ',
  orderNumber:'Mã đơn', totalVnd:'Tổng tiền', outstandingAmountVnd:'Còn nợ', dueAt:'Đến hạn',
  createdAt:'Ngày đặt', overdueAmountVnd:'Đã quá hạn', dueNowVnd:'Cần thanh toán',
  paidThisMonthVnd:'Đã trả trong tháng', customerReceivableVnd:'Phải thu khách hàng',
  platformPayableVnd:'Sàn phải trả nhà cung cấp', overduePayableVnd:'Khoản phải trả quá hạn',
  orders:'Đơn hàng', waiting:'Đơn cần xử lý', outstanding:'Công nợ còn lại', collected:'Công nợ đã thu',
  allocated:'Tiền đã phân bổ', refunded:'Tiền đã hoàn', lowStock:'Tồn dưới mức bán tối thiểu',
  pending:'Sản phẩm chờ duyệt', vendors:'Nhà cung cấp', buyers:'Người mua', count:'Số tài khoản',
  goodsAmountVnd:'Tiền hàng', orderedKg:'Đã đặt (kg)', demoKg:'Giao dịch ghi nhận (kg)',
  simulatedKg:'Dữ liệu thực nghiệm (kg)', committedKg:'Đã cam kết (kg)', P10:'P10', P50:'P50', P90:'P90',
  modelVersion:'Phiên bản mô hình', datasetVersion:'Phiên bản dữ liệu', publishedAt:'Ngày công bố',
  requests:'Lượt gọi', inputTokens:'Token đầu vào', outputTokens:'Token đầu ra', note:'Ghi chú',
  WAPE:'Sai số WAPE (%)', MAE:'Sai số MAE (kg)', RMSE:'Sai số RMSE (kg)', scope:'Phạm vi',
};
const statusLabels: Record<string,string> = {
  AWAITING_VENDOR_CONFIRMATION:'Chờ nhà cung cấp xác nhận', AWAITING_CONFIRMATION:'Chờ xác nhận',
  READY_FOR_PAYMENT:'Sẵn sàng thanh toán', PENDING_PAYMENT:'Chờ thanh toán',
  FINANCIAL_AUTHORIZED:'Đã xác nhận điều kiện thanh toán', PAID:'Đã thanh toán', PROCESSING:'Đang xử lý',
  CONFIRMED:'Đã xác nhận', PREPARING:'Đang chuẩn bị', READY_TO_SHIP:'Sẵn sàng giao', SHIPPED:'Đang giao',
  DELIVERED:'Đã giao, chờ nghiệm thu', COMPLETED:'Đã hoàn tất', CANCELLED:'Đã hủy',
  PAYMENT_EXPIRED:'Quá hạn thanh toán', CONFIRMATION_EXPIRED:'Quá hạn xác nhận', OPEN:'Còn nợ',
  NOT_DUE:'Chưa đến hạn', DUE_TODAY:'Đến hạn hôm nay', OVERDUE:'Đã quá hạn', SETTLED:'Đã tất toán',
  ACTIVE:'Đang hiệu lực', PENDING_ACCEPTANCE:'Chờ chấp nhận', SUSPENDED:'Tạm khóa', EXPIRED:'Hết hiệu lực',
  NOT_APPLIED:'Chưa đăng ký', OK:'Có dự báo', LOW_HISTORY:'Lịch sử còn ít',
  INSUFFICIENT_HISTORY:'Lịch sử chưa đủ', RESTRICTED:'Chưa đủ điều kiện công bố',
  NO_DATA:'Chưa có dữ liệu', UNSUPPORTED_UNIT:'Đơn vị chưa được hỗ trợ',
  KG:'kg', BAG:'Bao', BOX:'Hộp', BUNCH:'Bó', PIECE:'Cái',
};
const paymentStatuses: Record<string,string> = {
  NOT_REQUESTED:'Chưa yêu cầu thanh toán', PENDING:'Đang chờ thanh toán',
  PARTIALLY_PAID:'Đã trả một phần', SUCCEEDED:'Đã thanh toán', FAILED:'Thanh toán thất bại',
  EXPIRED:'Hết hạn thanh toán', REFUND_REQUIRED:'Cần hoàn tiền', REFUND_PENDING:'Đang hoàn tiền', REFUNDED:'Đã hoàn tiền',
};

@Component({
  selector:'app-kaggri-assistant',
  imports:[CommonModule,FormsModule,RouterLink],
  templateUrl:'./assistant.component.html',
  styleUrl:'./assistant.component.scss',
})
export class AssistantComponent {
  private readonly auth=inject(AuthService);
  private readonly api=inject(AssistantApiService);
  private readonly router=inject(Router);
  private readonly browser=isPlatformBrowser(inject(PLATFORM_ID));
  readonly role=computed(()=>String(this.auth.currentUser()?.role??'').toLowerCase());
  readonly path=signal(this.router.url);
  readonly visible=computed(()=>this.browser&&!!this.auth.currentUser()&&['buyer','vendor','admin'].includes(this.role())&&this.path().startsWith('/'+this.role()));
  readonly open=signal(false);
  readonly expanded=signal(false);
  readonly showHistory=signal(false);
  readonly busy=signal(false);
  readonly available=signal(false);
  readonly error=signal('');
  readonly conversations=signal<AssistantConversation[]>([]);
  readonly messages=signal<AssistantMessage[]>([]);
  readonly active=signal<string|null>(null);
  readonly contextEnabled=signal(true);
  readonly context=computed(()=>{
    if(!this.contextEnabled())return {};
    const path=this.path().split('?')[0];
    if(path.startsWith('/buyer/checkout'))return {page:'BUYER_CHECKOUT',checkoutQuoteId:this.api.checkoutQuoteId()};
    if(path.startsWith('/buyer/product/'))return {page:'BUYER_PRODUCT',productSlug:decodeURIComponent(path.split('/')[3]??'')};
    return {page:path.replace(/[^a-zA-Z0-9/_-]/g,'').slice(0,80)};
  });
  readonly suggestions=computed(()=>this.role()==='buyer'?(this.path().includes('/checkout')?['Vì sao tôi không thể mua chịu?','Tôi được phép dùng phương thức nào?']:['Tìm 500 kg gạo ST25 có sẵn','So sánh nhà cung cấp gạo ST25','Tôi còn bao nhiêu công nợ?']):this.role()==='vendor'?['Đơn hàng nào đang cần xử lý?','Sản phẩm nào sắp hết hàng?','Dự báo nhu cầu cửa hàng tôi 4 tuần tới']:['Tổng quan công nợ toàn sàn','Mặt hàng bán chạy 30 ngày qua','Mô hình dự báo AI-01 hiện tại thế nào?']);
  draft=''; private generation=0; private lastQuestion='';
  constructor(){
    this.router.events.pipe(takeUntilDestroyed()).subscribe(e=>{if(e instanceof NavigationEnd){this.path.set(e.urlAfterRedirects);this.contextEnabled.set(true);}});
    effect(()=>{this.auth.currentUser()?.id;untracked(()=>{this.generation++;this.open.set(false);this.busy.set(false);this.active.set(null);this.messages.set([]);this.conversations.set([]);this.error.set('');this.draft='';this.lastQuestion='';});});
    effect(()=>{const request=this.api.launchRequest();if(request)untracked(()=>{if(this.visible()&&!this.open())void this.toggle();});});
  }
  async toggle(){
    if(this.open()){this.open.set(false);return;}
    this.open.set(true);const g=this.generation;
    try{const cap=await firstValueFrom(this.api.capabilities());if(g!==this.generation)return;this.available.set(cap.available);if(!cap.available){this.error.set('Kaggri Assistant chưa được cấu hình Gemini.');return;}const conversations=await firstValueFrom(this.api.list());if(g===this.generation)this.conversations.set(conversations);}
    catch{if(g===this.generation)this.error.set('Không tải được trợ lý. Vui lòng thử lại.');}
  }
  newChat(){if(this.busy())return;this.active.set(null);this.messages.set([]);this.showHistory.set(false);this.error.set('');}
  async select(id:string){if(this.busy())return;const g=this.generation;try{const messages=await firstValueFrom(this.api.messages(id));if(g!==this.generation)return;this.active.set(id);this.messages.set(messages);this.showHistory.set(false);this.error.set('');}catch{if(g===this.generation)this.error.set('Không tải được hội thoại.');}}
  async remove(id:string){if(this.busy())return;const g=this.generation;try{await firstValueFrom(this.api.delete(id));if(g!==this.generation)return;this.conversations.update(c=>c.filter(x=>x.id!==id));if(this.active()===id)this.newChat();}catch{if(g===this.generation)this.error.set('Không xóa được hội thoại.');}}
  async send(question=this.draft){
    const message=question.trim();if(!message||this.busy()||!this.available())return;
    const g=this.generation;this.busy.set(true);this.error.set('');this.draft='';this.lastQuestion=message;
    try{
      let id=this.active();
      if(!id){const c=await firstValueFrom(this.api.create());if(g!==this.generation)return;id=c.id;this.active.set(id);this.conversations.update(cs=>[c,...cs]);}
      const localId=crypto.randomUUID();
      this.messages.update(ms=>[...ms,{id:localId,role:'USER',content:message,status:'PENDING',createdAt:new Date().toISOString()}]);
      const reply=await firstValueFrom(this.api.send(id,message,this.context(),localId));if(g!==this.generation)return;
      this.messages.update(ms=>[...ms.map(m=>m.id===localId?{...m,status:'COMPLETED'}:m),reply]);
      this.lastQuestion='';
      const conversations=await firstValueFrom(this.api.list()).catch(()=>null);
      if(g===this.generation&&conversations)this.conversations.set(conversations);
    }catch(e){if(g!==this.generation)return;const error=e as {error?:{error?:{message?:string}};status?:number};this.error.set(error.error?.error?.message??(error.status===429?'Đã hết hạn mức Gemini. Hãy thử lại sau.':'Không nhận được phản hồi. Vui lòng thử lại.'));this.messages.update(ms=>ms.map(m=>m.status==='PENDING'?{...m,status:'FAILED'}:m));}
    finally{if(g===this.generation)this.busy.set(false);}
  }
  retry(){if(this.lastQuestion)void this.send(this.lastQuestion);else{this.open.set(false);void this.toggle();}}
  columns(card:AssistantCard){
    return [...new Set(card.rows.flatMap(row=>Object.keys(row)))].filter(key=>Object.hasOwn(fieldLabels,key));
  }
  label(key:string){return fieldLabels[key]??'';}
  forecastSourceText(value:unknown):string {
    return typeof value==='string'?value
      .replace(/Dữ liệu thực nghiệm có mô phỏng\./gu,'Nguồn có dữ liệu tạo cho thực nghiệm.')
      .replace(/PBL6_EXPERIMENT/gu,'Nguồn thực nghiệm')
      .replace(/DEMO_ONLY/gu,'Chỉ giao dịch ghi nhận'):'';
  }
  display(key:string,value:unknown):string{
    if(value===null||value===undefined||value==='')return '—';
    if(typeof value==='boolean')return value?'Có':'Không';
    if(['createdAt','dueAt','publishedAt','week'].includes(key) && typeof value==='string'){
      const date=new Date(value);
      if(Number.isFinite(date.getTime())) return new Intl.DateTimeFormat('vi-VN',{dateStyle:'medium',timeZone:'Asia/Ho_Chi_Minh'}).format(date);
    }
    if(/Vnd$/i.test(key)&&!isNaN(Number(value)))return Number(value).toLocaleString('vi-VN')+' đ';
    if(key.endsWith('Bps')&&typeof value==='number')return (value/100).toLocaleString('vi-VN')+'%';
    if(typeof value==='number')return value.toLocaleString('vi-VN',{maximumFractionDigits:3});
    if(typeof value==='string'&&['status','paymentStatus','dueStatus','unit'].includes(key)){
      return (key==='paymentStatus'?paymentStatuses:statusLabels)[value]??'Xem chi tiết';
    }
    return typeof value==='string'?value:'—';
  }

  image(value:unknown):string {const url=String(value??'');return url.startsWith('/api/v1/products/')?environment.apiUrl.replace(/\/api\/v1$/,'')+url:'';}
  percent(card:AssistantCard,row:Record<string,unknown>){const max=Math.max(1,...card.rows.map(r=>Number(r['P90']??0)));return Number(row['P50']??0)/max*100;}
  canNavigate(path:string|undefined){return !!path&&path.startsWith('/'+this.role()+'/');}
}
