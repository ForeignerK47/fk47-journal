#property strict
#property version "1.000"
#property description "The Journal Lab - read-only MT5 synchronization"
input string JournalUrl="http://127.0.0.1:3000/api/mt5-sync";
input string SyncToken="";
input int SyncSeconds=5;
bool dirty=true;
string Q(string s)
{
 StringReplace(s,"\\","\\\\");
 StringReplace(s,"\"","\\\"");
 StringReplace(s,"\r","\\r");
 StringReplace(s,"\n","\\n");
 StringReplace(s,"\t","\\t");
 return "\""+s+"\"";
}
string Num(double n){return DoubleToString(n,12);}
int OnInit()
{
 if(StringLen(SyncToken)<32 || SyncSeconds<1 || JournalUrl!="http://127.0.0.1:3000/api/mt5-sync")
 {Print("Configure local journal URL and token.");return INIT_PARAMETERS_INCORRECT;}
 if(!EventSetTimer(SyncSeconds))return INIT_FAILED;
 return INIT_SUCCEEDED;
}
void OnDeinit(const int reason){EventKillTimer();}
void OnTradeTransaction(const MqlTradeTransaction &trans,const MqlTradeRequest &request,const MqlTradeResult &result){dirty=true;}
void OnTimer()
{
 static datetime last=0;
 static long watermark=0;
 static bool forceFull=true;
 static bool failed=false;
 static datetime lastError=0;

 if(!TerminalInfoInteger(TERMINAL_CONNECTED))return;
 bool full=forceFull || TimeLocal()-last>=3600;
 bool delta=!full && dirty;
 long nextWatermark=watermark;
 if((full || delta) && !HistorySelect(full ? 0 : (datetime)(watermark/1000),TimeTradeServer()+86400)){Print("HistorySelect failed");return;}
 string login=IntegerToString(AccountInfoInteger(ACCOUNT_LOGIN));
 string body="{\"login\":"+Q(login)+",\"server\":"+Q(AccountInfoString(ACCOUNT_SERVER))+",\"currency\":"+Q(AccountInfoString(ACCOUNT_CURRENCY))+",\"deals\":[";
 if(delta) StringReplace(body,"\"deals\":[","\"mode\":\"incremental\",\"deals\":[");
 else if(!full) StringReplace(body,"\"deals\":[","\"mode\":\"snapshot\",\"deals\":[");
 int count=0;
 for(int i=0;(full || delta) && i<HistoryDealsTotal();i++)
 {
  ulong t=HistoryDealGetTicket(i);
  if(t==0){Print("Cannot read deal");return;}
  long type=HistoryDealGetInteger(t,DEAL_TYPE);
  if(type!=DEAL_TYPE_BUY && type!=DEAL_TYPE_SELL)continue;
  long stamp=HistoryDealGetInteger(t,DEAL_TIME_MSC);
  if(delta && stamp<watermark)continue;
  if(stamp>nextWatermark)nextWatermark=stamp;
  long entry=HistoryDealGetInteger(t,DEAL_ENTRY);
  string effect="";
  if(entry==DEAL_ENTRY_IN)effect="in";
  else if(entry==DEAL_ENTRY_OUT)effect="out";
  else if(entry==DEAL_ENTRY_INOUT)effect="inout";
  else if(entry==DEAL_ENTRY_OUT_BY)effect="outby";
  else {Print("Unknown deal entry");return;}
  if(count>=20000){Print("History exceeds 20000 deals; sync stopped.");return;}
  if(count++>0)body+=",";
  double fee=-(HistoryDealGetDouble(t,DEAL_COMMISSION)+HistoryDealGetDouble(t,DEAL_SWAP)+HistoryDealGetDouble(t,DEAL_FEE));
  body+="{\"ticket\":"+Q(StringFormat("%I64u",t))+
   ",\"position\":"+Q(IntegerToString(HistoryDealGetInteger(t,DEAL_POSITION_ID)))+
   ",\"symbol\":"+Q(HistoryDealGetString(t,DEAL_SYMBOL))+
   ",\"side\":"+Q(type==DEAL_TYPE_BUY?"buy":"sell")+
   ",\"entry\":"+Q(effect)+
   ",\"time\":"+IntegerToString(HistoryDealGetInteger(t,DEAL_TIME_MSC))+
   ",\"volume\":"+Num(HistoryDealGetDouble(t,DEAL_VOLUME))+
   ",\"price\":"+Num(HistoryDealGetDouble(t,DEAL_PRICE))+
   ",\"fee\":"+Num(fee)+
   ",\"profit\":"+Num(HistoryDealGetDouble(t,DEAL_PROFIT))+"}";
 }
 body+="],\"snapshot\":{\"balance\":"+Num(AccountInfoDouble(ACCOUNT_BALANCE))+",\"equity\":"+Num(AccountInfoDouble(ACCOUNT_EQUITY))+",\"positions\":[";
 int total=PositionsTotal();
 for(int i=0;i<total;i++)
 {
  if(PositionGetTicket(i)==0)return;
  if(i>0)body+=",";
  body+="{\"id\":"+Q(IntegerToString(PositionGetInteger(POSITION_IDENTIFIER)))+
   ",\"symbol\":"+Q(PositionGetString(POSITION_SYMBOL))+
   ",\"side\":"+Q(PositionGetInteger(POSITION_TYPE)==POSITION_TYPE_BUY?"buy":"sell")+
   ",\"quantity\":"+Num(PositionGetDouble(POSITION_VOLUME))+
   ",\"entry\":"+Num(PositionGetDouble(POSITION_PRICE_OPEN))+
   ",\"sl\":"+Num(PositionGetDouble(POSITION_SL))+
   ",\"tp\":"+Num(PositionGetDouble(POSITION_TP))+
   ",\"profit\":"+Num(PositionGetDouble(POSITION_PROFIT))+"}";
 }
 if(PositionsTotal()!=total)return;
 body+="]}}";
 char data[], response[];
 string headers;
 int n=StringToCharArray(body,data,0,WHOLE_ARRAY,CP_UTF8);
 if(n<=0)return;
 ArrayResize(data,n-1);
 ResetLastError();
 int status=WebRequest("POST",JournalUrl,"Content-Type: application/json\r\nAuthorization: Bearer "+SyncToken+"\r\n",5000,data,response,headers);
 if(status==200){if(full || delta){dirty=false;watermark=nextWatermark;}if(full){forceFull=false;last=TimeLocal();}if(failed || full || count>0)Print("Journal sync OK: ",count," deals");failed=false;}
 else {dirty=true;forceFull=true;if(!failed || TimeLocal()-lastError>=60){Print("Journal sync failed: HTTP ",status," MT5 error ",GetLastError());lastError=TimeLocal();}failed=true;}
}
