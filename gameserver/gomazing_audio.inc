// Current unmodified app-music-player. RPC250 op8/type3 = AudioChannelVehicle.
// See research/audio-system/native-decoder.txt; no generic SA-MP global stream.
// Native voice settings control 5 scales mix category 1 independently of source gain.
#define AUDIO_SYSTEM_VOLUME_CATEGORY 1
stock AudioNotify(p,const text[]){return RadialNotice(p,text);}
stock AudioLabelStateFor(v)
{
    // Off/end differs from pause: never advertise an idle installation as playing.
    if(!AudioValid(v)||AudioIndex[v]<0||!AudioTrackAllowed(AudioQueueOwner[v],AudioTrack(v)))return 0;
    return AudioPlaying[v]?1:2;
}
stock AudioLabelDrop(p,s)
{
    new vehicle=AudioLabelVehicle[p][s];
    if(vehicle>0&&vehicle<MAX_VEHICLES)AudioLabelKnown[p][vehicle/32]&=~(1<<(vehicle%32));
    if(AudioLabelVehicle[p][s]&&IsPlayerConnected(p))DeletePlayer3DTextLabel(p,AudioLabelId[p][s]);
    AudioLabelVehicle[p][s]=0;AudioLabelSerial[p][s]=0;AudioLabelState[p][s]=0;
}
stock AudioLabelHideForMenu(p)
{
    for(new s;s<AUDIO_LABEL_SLOTS;s++)if(AudioLabelVehicle[p][s])AudioLabelDrop(p,s);
    return 1;
}
stock AudioLabelApply(p,v,status)
{
    if(CefInputHeld[p])status=0;
    if(!status&&!(AudioLabelKnown[p][v/32]&(1<<(v%32))))return 0;
    new s=-1,free=-1;
    for(new i;i<AUDIO_LABEL_SLOTS;i++)
    {if(AudioLabelVehicle[p][i]==v)s=i;else if(!AudioLabelVehicle[p][i]&&free<0)free=i;}
    if(s>=0&&(status==0||AudioLabelSerial[p][s]!=VehicleSerial[v])){AudioLabelDrop(p,s);free=s;s=-1;}
    if(!status)return 0;
    if(s>=0&&AudioLabelState[p][s]==status)return 1;
    new text[100];
    // Words confirmed by the user's Amazing frame; colours/placement approximate.
    format(text,sizeof text,status==1?"{FFFFFF}Аудиосистема\n{B7DE47}Играет":"{FFFFFF}Аудиосистема\n{FF4545}На паузе");
    if(s>=0)
    {
        GMUpdatePlayer3DTextLabelText(p,AudioLabelId[p][s],0xFFFFFFFF,text);AudioLabelState[p][s]=status;
        return 1;
    }
    if(free<0)return 0;
    new PlayerText3D:label=GMCreatePlayer3DTextLabel(p,text,0xFFFFFFFF,0.0,0.0,0.4,20.0,INVALID_PLAYER_ID,v,1);
    if(label==PlayerText3D:INVALID_3DTEXT_ID)return 0;
    AudioLabelKnown[p][v/32]|=1<<(v%32);
    AudioLabelVehicle[p][free]=v;AudioLabelSerial[p][free]=VehicleSerial[v];AudioLabelState[p][free]=status;AudioLabelId[p][free]=label;return 1;
}
// The sorted MySQL snapshot keeps stable database IDs without indexing arrays by ID.
new Cache:AudioCatalogRestored = MYSQL_INVALID_CACHE;
stock Cache:AudioCatalogEnter(Cache:catalog=MYSQL_INVALID_CACHE)
{
    new Cache:previous = MYSQL_INVALID_CACHE;
    if(cache_is_any_active())previous=cache_save();
    // Deleting a cache that aliases the active result clears that result.
    cache_unset_active();
    if(AudioCatalogRestored!=MYSQL_INVALID_CACHE)cache_delete(AudioCatalogRestored);
    AudioCatalogRestored=MYSQL_INVALID_CACHE;
    cache_set_active(catalog==MYSQL_INVALID_CACHE?AudioCatalogCache:catalog);
    return previous;
}
stock AudioCatalogLeave(Cache:previous)
{
    if(previous==MYSQL_INVALID_CACHE)cache_unset_active();
    else
    {
        cache_set_active(previous);
        AudioCatalogRestored=previous;
    }
}
stock AudioCatalogFind(id)
{
    new low,high=AudioCatalogRows-1,value;
    while(low<=high)
    {
        new row=low+(high-low)/2;
        cache_get_value_index_int(row,0,value);
        if(value==id)return row;
        if(value<id)low=row+1;
        else high=row-1;
    }
    return -1;
}
stock AudioCatalogRead(id,&owner,&duration,title[97],artist[97],url[385])
{
    if(id<=0||AudioCatalogCache==MYSQL_INVALID_CACHE)return 0;
    new Cache:previous=AudioCatalogEnter(),row=AudioCatalogFind(id);
    if(row>=0)
    {
        cache_get_value_index_int(row,1,owner);
        cache_get_value_index_int(row,2,duration);
        cache_get_value_index(row,3,title,97);
        cache_get_value_index(row,4,artist,97);
        cache_get_value_index(row,5,url,385);
        AudioNormalizeURL(url,385);
    }
    AudioCatalogLeave(previous);
    return row>=0;
}
stock AudioTrackAllowed(account,id)
{
    if(id<=0||AudioCatalogCache==MYSQL_INVALID_CACHE)return 0;
    new Cache:previous=AudioCatalogEnter(),row=AudioCatalogFind(id),owner=-1;
    if(row>=0)cache_get_value_index_int(row,1,owner);
    AudioCatalogLeave(previous);
    return owner>=0&&(owner==0||owner==account);
}
stock AudioTrackDuration(id)
{
    if(id<=0||AudioCatalogCache==MYSQL_INVALID_CACHE)return 0;
    new Cache:previous=AudioCatalogEnter(),row=AudioCatalogFind(id),duration;
    if(row>=0)cache_get_value_index_int(row,2,duration);
    AudioCatalogLeave(previous);
    return duration;
}
stock AudioCatalogListRow(account,row)
{
    new owner,id;
    cache_get_value_index_int(row,1,owner);
    if(owner==account)cache_get_value_index_int(row,0,id);
    return id;
}
stock AudioValid(v)
{
    return v>0&&v<MAX_VEHICLES&&AudioOwned[v]!=0&&AudioSerial[v]==VehicleSerial[v]&&IsValidVehicle(v);
}
stock AudioCanControl(p,v)
{
    new playerState=GetPlayerState(p);
    return AudioReady&&AccountLogged[p]&&InventoryReady[p]&&!DpsRestricted(p)&&AdminJailUntil[p]<=gettime()&&
        (playerState==PLAYER_STATE_DRIVER||playerState==PLAYER_STATE_PASSENGER)&&GetPlayerVehicleID(p)==v&&AudioValid(v)&&
        GetPlayerVirtualWorld(p)==GetVehicleVirtualWorld(v)&&GetPlayerInterior(p)==VehicleLinkedInterior[v];
}
stock AudioSession(p)
{
    new v=AudioUIVehicle[p];
    return NFMode[p]==NF_MUSIC&&NFOwnerSession[p]==AccountSession[p]&&AudioCanControl(p,v)&&AudioUISerial[p]==VehicleSerial[v]&&
        NFServiceWorld[p]==GetPlayerVirtualWorld(p)&&NFServiceInterior[p]==GetPlayerInterior(p);
}
stock AudioListening(p,v){return (AudioListeners[p][v/32]&(1<<(v%32)))!=0;}
stock AudioDetach(p,v)
{
    if(!AudioListening(p,v))return 0;
    AudioListeners[p][v/32]&=~(1<<(v%32));
    if(IsPlayerConnected(p)&&VoiceReady[p])
    {
        new BitStream:b=BS_New();BS_WriteValue(b,PR_UINT8,9,PR_UINT16,AUDIO_CHANNEL_BASE+v);VoiceSend(p,b);BS_Delete(b);
    }
    return 1;
}
stock AudioPosition(v)
{
    new pos=AudioOffset[v];if(AudioPlaying[v])pos+=GetTickCount()-AudioStarted[v];
    return pos<0?0:pos;
}
stock AudioTrack(v)
{
    new i=AudioIndex[v];return i>=0&&i<AudioCount[v]?AudioList[v][i]:0;
}
stock AudioAttach(p,v,const url[])
{
    new BitStream:b=BS_New();
    BS_WriteValue(b,PR_UINT8,8,PR_UINT16,AUDIO_CHANNEL_BASE+v,PR_UINT16,0,PR_UINT16,0,
        PR_FLOAT,float(AudioVolume[v])/100.0,PR_UINT32,AUDIO_SYSTEM_VOLUME_CATEGORY,PR_UINT8,3,PR_UINT16,v,PR_FLOAT,AUDIO_RANGE,
        PR_UINT16,1,PR_UINT16,1,PR_BOOL,true,PR_UINT16,strlen(url),PR_STRING,url,
        PR_UINT32,GetTickCount(),PR_FLOAT,1.0,PR_BOOL,false,PR_BOOL,false,PR_UINT32,AudioPosition(v),PR_UINT16,0);
    new sent=VoiceSend(p,b);BS_Delete(b);
    if(sent)AudioListeners[p][v/32]|=1<<(v%32);return sent;
}
stock AudioListenerScene(p,v,status,world,interior,Float:x,Float:y,Float:z,&bool:label,&bool:hear)
{
    label=false;hear=false;
    if(!status||!AccountLogged[p]||GetPlayerVirtualWorld(p)!=world||GetPlayerInterior(p)!=interior)return;
    new pedState=GetPlayerState(p);
    if(pedState==PLAYER_STATE_SPECTATING||pedState==PLAYER_STATE_WASTED)return;
    new bool:ready=(status==1&&VoiceReady[p]);
    if((pedState==PLAYER_STATE_DRIVER||pedState==PLAYER_STATE_PASSENGER)&&GetPlayerVehicleID(p)==v)
    {
        // A verified occupant already has this car. Its separate stream-in
        // flag and eye position can lag behind entering or being seated.
        label=true;hear=ready;return;
    }
    if(!IsPlayerInRangeOfPoint(p,ready?AUDIO_RANGE:20.0,x,y,z)||!IsVehicleStreamedIn(v,p))return;
    label=!ready||bool:IsPlayerInRangeOfPoint(p,20.0,x,y,z);
    hear=ready;
}
stock AudioResync(v,bool:restart=true)
{
    new status=AudioLabelStateFor(v),world,interior,Float:x,Float:y,Float:z,url[385],bool:readTrack;
    if(status)
    {
        world=GetVehicleVirtualWorld(v);interior=VehicleLinkedInterior[v];
        if(!GetVehiclePos(v,x,y,z))status=0;
    }
    for(new i;i<PerfConnectedCount;i++)
    {
        new p=PerfConnected[i],bool:label,bool:hear;
        AudioListenerScene(p,v,status,world,interior,x,y,z,label,hear);
        AudioLabelApply(p,v,label?status:0);
        new bool:listening=bool:AudioListening(p,v);
        if(listening&&(restart||!hear)){AudioDetach(p,v);listening=false;}
        if(hear&&!listening)
        {
            if(!readTrack)
            {
                new owner,duration,title[97],artist[97];
                if(!AudioCatalogRead(AudioTrack(v),owner,duration,title,artist,url)||owner&&owner!=AudioQueueOwner[v])url[0]=0;
                readTrack=true;
            }
            if(url[0])AudioAttach(p,v,url);
        }
    }
}
stock AudioStop(v)
{
    AudioPlaying[v]=false;AudioOffset[v]=0;AudioStarted[v]=0;AudioIndex[v]=-1;
    for(new p;p<MAX_PLAYERS;p++){AudioDetach(p,v);if(AudioLabelKnown[p][v/32]&(1<<(v%32)))for(new s;s<AUDIO_LABEL_SLOTS;s++)if(AudioLabelVehicle[p][s]==v)AudioLabelDrop(p,s);}
}
stock AudioVehicleDestroy(v)
{
    if(v<1||v>=MAX_VEHICLES)return 0;
    if(AudioOwned[v])
    {
        AudioStop(v);
        for(new p;p<MAX_PLAYERS;p++)if(AudioUIVehicle[p]==v){if(NFMode[p]==NF_MUSIC)NFClose(p);AudioUIVehicle[p]=0;AudioUISerial[p]=0;}
    }
    else {AudioPlaying[v]=false;AudioOffset[v]=0;AudioStarted[v]=0;AudioIndex[v]=-1;}
    AudioOwned[v]=0;AudioQueueOwner[v]=0;AudioOwner[v]=0;AudioSerial[v]=0;AudioCount[v]=0;AudioVolume[v]=80;AudioRepeat[v]=0;
    return 1;
}
stock AudioReset(p)
{
    for(new s;s<AUDIO_LABEL_SLOTS;s++)AudioLabelDrop(p,s);
    for(new v=1;v<MAX_VEHICLES;v++)if(AudioListening(p,v))AudioDetach(p,v);
    AudioUIVehicle[p]=0;AudioUISerial[p]=0;AudioDialogKind[p]=0;AudioDialogSession[p]=0;AudioInstallVehicle[p]=0;AudioRowCount[p]=0;
}
stock AudioApplyLibrary(v,const list[],count)
{
    new track=AudioTrack(v),index=-1;
    for(new i;i<count;i++)if(track&&list[i]==track)index=i;
    // Uploads and reordering can change the queue while this track is audible.
    // Keep its clock and native listener bindings if it remains in the queue.
    if(index<0&&track)AudioStop(v);
    AudioIndex[v]=index;
    AudioCount[v]=count;
    for(new i;i<count;i++)AudioList[v][i]=list[i];
    return 1;
}
stock AudioLibraryLoad(v)
{
    new q[256],list[AUDIO_PLAYLIST],n;
    mysql_format(AccountDB,q,sizeof q,"SELECT track_id FROM gomazing_audio_library WHERE account_id=%d ORDER BY position,track_id",AudioQueueOwner[v]);
    new Cache:c=mysql_query(AccountDB,q);
    if(mysql_errno(AccountDB)){cache_delete(c);return 0;}
    for(new r;r<cache_num_rows()&&n<AUDIO_PLAYLIST;r++)
    {
        new id;cache_get_value_name_int(r,"track_id",id);
        if(AudioTrackAllowed(AudioQueueOwner[v],id))list[n++]=id;
    }
    cache_delete(c);new bool:changed=n!=AudioCount[v];for(new r;r<n;r++)if(AudioList[v][r]!=list[r])changed=true;
    if(!changed)return 1;
    return AudioApplyLibrary(v,list,n);
}
stock AudioVehicleLoad(v,id,owner)
{
    AudioVehicleDestroy(v);if(!AudioReady)return 1;
    new q[256];mysql_format(AccountDB,q,sizeof q,"SELECT volume,repeat_mode FROM gomazing_vehicle_audio WHERE vehicle_id=%d",id);
    new Cache:c=mysql_query(AccountDB,q);
    if(mysql_errno(AccountDB)){cache_delete(c);return 0;}
    if(!cache_num_rows()){cache_delete(c);return 1;}
    new volume,repeat;cache_get_value_name_int(0,"volume",volume);cache_get_value_name_int(0,"repeat_mode",repeat);cache_delete(c);
    if(volume<0||volume>100||repeat<0||repeat>2)return 0;
    AudioOwned[v]=id;AudioOwner[v]=owner;AudioQueueOwner[v]=owner;AudioSerial[v]=VehicleSerial[v];AudioVolume[v]=volume;AudioRepeat[v]=repeat;
    return AudioLibraryLoad(v);
}
// Keep storage and catalogue IDs intact. Send clients the public HTTPS route
// for project-owned tokens, including tracks saved before the host migration.
stock AudioMusicToken(const url[],offset)
{
    if(strlen(url)!=offset+52||strcmp(url[offset+48],".mp3"))return 0;
    for(new i=offset;i<offset+48;i++)if(!((url[i]>='0'&&url[i]<='9')||(url[i]>='a'&&url[i]<='f')))return 0;
    return 1;
}
stock AudioNormalizeURL(url[],size=385,bool:validateExternal=false)
{
    static const canonical[]="https://gomazing5.online/media/music/";
    static const origins[][]={"https://gomazing5.online/media/music/"};
    if(!strcmp(url,canonical,false,sizeof canonical-1))return AudioMusicToken(url,sizeof canonical-1);
    for(new i;i<sizeof origins;i++)
    {
        new offset=strlen(origins[i]);
        if(strcmp(url,origins[i],false,offset))continue;
        if(!AudioMusicToken(url,offset)||size<sizeof canonical+52)return 0;
        new tail[53];
        strmid(tail,url,offset,offset+52,sizeof tail);
        strmid(url,canonical,0,sizeof canonical-1,size);
        strcat(url,tail,size);
        return 1;
    }
    return !validateExternal||AudioSafeURL(url);
}
stock AudioSafeURL(const url[])
{
    static const own[]="https://gomazing5.online/media/music/";
    if(!strcmp(url,own,false,sizeof own-1))return AudioMusicToken(url,sizeof own-1);
    new n=strlen(url);if(n<15||n>384||strcmp(url,"https://",false,8))return 0;
    for(new i;i<n;i++)if(url[i]<=32||url[i]>=127||url[i]=='|'||url[i]=='\\'||url[i]=='\"'||url[i]=='\'')return 0;
    return 1;
}
stock AudioCatalogLine(const line[],&id,title[],artist[],&duration,url[])
{
    new fields[5][385],field,j;
    for(new i;line[i]&&line[i]!=10&&line[i]!=13;i++)
    {
        if(line[i]=='|'){if(++field>4)return 0;j=0;}
        else {if(j>=384)return 0;fields[field][j++]=line[i];fields[field][j]=0;}
    }
    if(field!=4||!ParseInt(fields[0],id)||id<1||!ParseInt(fields[3],duration)||duration<1||
        strlen(fields[1])<5||strlen(fields[1])>96||strlen(fields[2])>96||!AudioNormalizeURL(fields[4],385,true))return 0;
    format(title,97,"%s",fields[1]);format(artist,97,"%s",fields[2]);format(url,385,"%s",fields[4]);return 1;
}
// A single SQL catalogue is shared with authenticated web uploads. TSV is
// retained as an administrator import of shared records; private IDs never recycle.
stock AudioCatalogSQL()
{
    new Cache:c=mysql_query(AccountDB,"SELECT revision FROM gomazing_audio_catalog_state WHERE id=1"),revision;
    if(mysql_errno(AccountDB)||cache_num_rows()!=1){cache_delete(c);return 0;}
    cache_get_value_name_int(0,"revision",revision);cache_delete(c);
    return AudioCatalogRefresh(revision);
}
stock AudioCatalogRefresh(revision)
{
    new Cache:c=mysql_query(AccountDB,"SELECT id,account_id,duration_ms,title,artist,url FROM gomazing_audio_tracks WHERE active=1 ORDER BY id");
    if(mysql_errno(AccountDB)){cache_delete(c);return 0;}
    return AudioCatalogApply(c,revision);
}
new AudioCatalogVehicleCursor=MAX_VEHICLES,AudioCatalogPlayerCursor=MAX_PLAYERS;
new Cache:AudioCatalogCandidate=MYSQL_INVALID_CACHE;
new AudioCatalogCandidateRevision,AudioCatalogCandidateRows,AudioCatalogCandidateRow,AudioCatalogCandidateLast;
new AudioCatalogCandidateAt,AudioCatalogValidationMs,AudioCatalogMaxSliceMs;
#define AUDIO_CATALOG_BUDGET_MS 3

stock AudioCatalogCancelCandidate()
{
    if(AudioCatalogCandidate!=MYSQL_INVALID_CACHE)cache_delete(AudioCatalogCandidate);
    AudioCatalogCandidate=MYSQL_INVALID_CACHE;
}

stock bool:AudioCatalogValidateRows(rows,&row,&last,budget=0)
{
    new id,owner,title[97],url[385],duration,started=GetTickCount();
    for(;row<rows;)
    {
        cache_get_value_index_int(row,0,id);cache_get_value_index_int(row,1,owner);cache_get_value_index_int(row,2,duration);
        cache_get_value_index(row,3,title,sizeof title);cache_get_value_index(row,5,url,sizeof url);
        if(id<=last||owner<0||!title[0]||duration<1||!AudioNormalizeURL(url,sizeof url,true))return false;
        last=id;
        ++row;
        if(budget&&!(row%16)&&GetTickCount()-started>=budget)break;
    }
    return true;
}

stock AudioCatalogCommit(Cache:c,rows,revision)
{
    cache_unset_active();
    new Cache:previous=AudioCatalogCache,previousRows=AudioCatalogRows,id;
    for(new v=1;v<MAX_VEHICLES;v++)
    {
        if(!AudioOwned[v]||!(id=AudioTrack(v)))continue;
        new oldOwner,oldDuration,oldTitle[97],oldArtist[97],oldUrl[385];
        if(!AudioCatalogRead(id,oldOwner,oldDuration,oldTitle,oldArtist,oldUrl))continue;
        AudioCatalogCache=c;AudioCatalogRows=rows;
        new owner,duration,url[385];
        new found=AudioCatalogRead(id,owner,duration,oldTitle,oldArtist,url);
        AudioCatalogCache=previous;AudioCatalogRows=previousRows;
        if(!found||oldOwner!=owner||oldDuration!=duration||strcmp(oldUrl,url))AudioStop(v);
    }
    AudioCatalogCache=c;AudioCatalogRows=rows;
    cache_unset_active();
    if(previous!=MYSQL_INVALID_CACHE)cache_delete(previous);
    AudioCatalogRevision=revision;
    for(new v=1;v<MAX_VEHICLES;v++)if(AudioOwned[v]&&AudioCount[v])
    {
        new list[AUDIO_PLAYLIST],count;
        for(new i;i<AudioCount[v];i++)
            if(AudioTrackAllowed(AudioQueueOwner[v],AudioList[v][i]))list[count++]=AudioList[v][i];
        if(count!=AudioCount[v])AudioApplyLibrary(v,list,count);
    }
    AudioCatalogVehicleCursor=1;
    AudioCatalogPlayerCursor=0;
    return 1;
}

stock AudioCatalogApply(Cache:c,revision)
{
    if(c==MYSQL_INVALID_CACHE)return 0;
    new row,last,rows=cache_num_rows();
    if(!AudioCatalogValidateRows(rows,row,last))
    {cache_delete(c);return 0;}
    AudioCatalogCancelCandidate();
    return AudioCatalogCommit(c,rows,revision);
}

stock AudioCatalogPump()
{
    if(AudioCatalogCandidate==MYSQL_INVALID_CACHE)return 0;
    new started=GetTickCount();
    new Cache:previous=AudioCatalogEnter(AudioCatalogCandidate);
    new bool:valid=AudioCatalogValidateRows(AudioCatalogCandidateRows,AudioCatalogCandidateRow,
        AudioCatalogCandidateLast,AUDIO_CATALOG_BUDGET_MS);
    new elapsed=GetTickCount()-started;
    AudioCatalogValidationMs+=elapsed;
    if(elapsed>AudioCatalogMaxSliceMs)AudioCatalogMaxSliceMs=elapsed;
    if(!valid)
    {
        AudioCatalogLeave(previous);
        AudioCatalogCancelCandidate();
        printf("[audio-catalog] rejected revision=%d row=%d; previous catalogue retained",AudioCatalogCandidateRevision,AudioCatalogCandidateRow);
        return 0;
    }
    if(AudioCatalogCandidateRow==AudioCatalogCandidateRows)
    {
        new Cache:c=AudioCatalogCandidate;
        AudioCatalogCandidate=MYSQL_INVALID_CACHE;
        new publishStarted=GetTickCount();
        AudioCatalogCommit(c,AudioCatalogCandidateRows,AudioCatalogCandidateRevision);
        printf("[audio-catalog] revision=%d rows=%d validate_ms=%d max_slice_ms=%d publish_ms=%d wall_ms=%d",
            AudioCatalogRevision,AudioCatalogRows,AudioCatalogValidationMs,AudioCatalogMaxSliceMs,
            GetTickCount()-publishStarted,GetTickCount()-AudioCatalogCandidateAt);
    }
    AudioCatalogLeave(previous);
    return 1;
}
stock AudioCatalogRefreshQueues()
{
    new started=GetTickCount(),processed;
    while(AudioCatalogVehicleCursor<MAX_VEHICLES)
    {
        new v=AudioCatalogVehicleCursor++;
        if(!AudioOwned[v]||!AudioValid(v))continue;
        AudioLibraryLoad(v);
        if(++processed>=8||GetTickCount()-started>=5)return 1;
    }
    while(AudioCatalogPlayerCursor<MAX_PLAYERS)
    {
        new p=AudioCatalogPlayerCursor++;
        if(NFMode[p]!=NF_MUSIC||!AudioSession(p))continue;
        if(AudioPersonalLoad(p))AudioSendUI(p);
        if(++processed>=8||GetTickCount()-started>=5)return 1;
    }
    return 1;
}
new bool:AudioCatalogPollPending,bool:AudioCatalogFetchPending;
stock AudioCatalogPoll()
{
    if(AudioCatalogPollPending||AudioCatalogFetchPending||AudioCatalogCandidate!=MYSQL_INVALID_CACHE||!DatabaseReady)return 0;
    if(!mysql_tquery(AccountDB,"SELECT revision FROM gomazing_audio_catalog_state WHERE id=1",
        "OnAudioCatalogRevision","i",AudioCatalogRevision))return 0;
    AudioCatalogPollPending=true;
    return 1;
}
forward OnAudioCatalogRevision(expected);
public OnAudioCatalogRevision(expected)
{
    if(!AudioCatalogPollPending)return 0;
    AudioCatalogPollPending=false;
    if(!AudioReady||!DatabaseReady||expected!=AudioCatalogRevision||cache_num_rows()!=1)return 0;
    new revision;
    if(!cache_get_value_name_int(0,"revision",revision)||revision==AudioCatalogRevision)return 1;
    if(mysql_tquery(AccountDB,"SELECT id,account_id,duration_ms,title,artist,url FROM gomazing_audio_tracks WHERE active=1 ORDER BY id",
        "OnAudioCatalogFetched","ii",expected,revision))AudioCatalogFetchPending=true;
    return 1;
}
forward OnAudioCatalogFetched(expected,revision);
public OnAudioCatalogFetched(expected,revision)
{
    AudioCatalogFetchPending=false;
    if(!AudioReady||!DatabaseReady||expected!=AudioCatalogRevision||AudioCatalogCandidate!=MYSQL_INVALID_CACHE)return 0;
    AudioCatalogCandidate=cache_save();
    if(AudioCatalogCandidate==MYSQL_INVALID_CACHE)return 0;
    AudioCatalogCandidateAt=GetTickCount();
    AudioCatalogCandidateRevision=revision;
    AudioCatalogCandidateRows=cache_num_rows();
    AudioCatalogCandidateRow=AudioCatalogCandidateLast=AudioCatalogValidationMs=AudioCatalogMaxSliceMs=0;
    return 1;
}
stock AudioCatalogQueryError(errorid,const callback[])
{
    if(!strcmp(callback,"OnAudioCatalogRevision"))AudioCatalogPollPending=false;
    else if(!strcmp(callback,"OnAudioCatalogFetched"))AudioCatalogFetchPending=false;
    else return 0;
    printf("[audio] Catalogue revision query failed code=%d; existing catalogue retained",errorid);
    return 1;
}
stock AudioCatalogLoad()
{
    new File:f,line[1100],id,title[97],artist[97],duration,url[385],n,q[1600];
    new bool:hasFile=fexist("audio-library.tsv")!=0;
    if(hasFile&&!WorldSQL("CREATE TEMPORARY TABLE IF NOT EXISTS gomazing_audio_import_ids(id INT UNSIGNED PRIMARY KEY) ENGINE=InnoDB"))return 0;
    if(hasFile&&!WorldSQL("DELETE FROM gomazing_audio_import_ids"))return 0;
    if(!WorldSQL("START TRANSACTION"))return 0;
    new bool:ok=bool:WorldSQL("SELECT id FROM gomazing_audio_catalog_state WHERE id=1 FOR UPDATE");
    if(hasFile&&ok)
    {
        f=fopen("audio-library.tsv",io_read);if(!f)ok=false;
        else
        {
            while(ok&&fread(f,line,sizeof line))
            {
                if(!line[0]||line[0]=='#'||line[0]==10||line[0]==13)continue;
                if(!AudioCatalogLine(line,id,title,artist,duration,url)){ok=false;break;}
                format(q,sizeof q,"INSERT INTO gomazing_audio_import_ids(id) VALUES(%d)",id);
                if(!WorldSQL(q)){ok=false;break;}
                mysql_format(AccountDB,q,sizeof q,"SELECT account_id FROM gomazing_audio_tracks WHERE id=%d",id);
                new Cache:c=mysql_query(AccountDB,q),owner;
                if(mysql_errno(AccountDB))ok=false;
                if(cache_num_rows())cache_get_value_name_int(0,"account_id",owner);
                cache_delete(c);if(!ok||owner){ok=false;break;}
                mysql_format(AccountDB,q,sizeof q,"INSERT INTO gomazing_audio_tracks(id,account_id,title,artist,duration_ms,url) VALUES(%d,0,'%e','%e',%d,'%e') ON DUPLICATE KEY UPDATE title=VALUES(title),artist=VALUES(artist),duration_ms=VALUES(duration_ms),url=VALUES(url)",id,title,artist,duration,url);
                ok=bool:WorldSQL(q);if(ok)n++;
            }
            fclose(f);
        }
    }
    if(ok)ok=WorldSQL("UPDATE gomazing_audio_catalog_state SET revision=revision+1,ready=1 WHERE id=1");
    if(ok)ok=WorldSQL("COMMIT");if(!ok){WorldSQL("ROLLBACK");return 0;}
    printf("[audio] Shared import validated: %d tracks; website uploads retained",n);return AudioCatalogSQL();
}
stock AudioInit()
{
    ItemWeight[AUDIO_ITEM]=BagCatalogValue(1000);ItemStack[AUDIO_ITEM]=BagCatalogValue(1);ItemPrice[AUDIO_ITEM]=0;NativeInvTypes[AUDIO_ITEM]=109;
    AcsUTF8("Аудиосистема",NativeInvNames[AUDIO_ITEM],128);
    if(!WorldSQL("CREATE TABLE IF NOT EXISTS gomazing_vehicle_audio(vehicle_id INT UNSIGNED PRIMARY KEY,volume TINYINT UNSIGNED NOT NULL DEFAULT 80,repeat_mode TINYINT UNSIGNED NOT NULL DEFAULT 0,installed_by INT UNSIGNED NOT NULL,created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,FOREIGN KEY(vehicle_id) REFERENCES gomazing_owned_vehicles(id) ON DELETE CASCADE) ENGINE=InnoDB"))return 0;
    if(!WorldSQL("CREATE TABLE IF NOT EXISTS gomazing_audio_library(account_id INT UNSIGNED NOT NULL,track_id INT UNSIGNED NOT NULL,position TINYINT UNSIGNED NOT NULL,PRIMARY KEY(account_id,track_id),KEY audio_library_track_id(track_id),FOREIGN KEY(account_id) REFERENCES gomazing_accounts(id) ON DELETE CASCADE) ENGINE=InnoDB"))return 0;
    if(!WorldSQL("CREATE TABLE IF NOT EXISTS gomazing_audio_catalog_state(id TINYINT UNSIGNED PRIMARY KEY,revision INT UNSIGNED NOT NULL DEFAULT 0,ready TINYINT UNSIGNED NOT NULL DEFAULT 0) ENGINE=InnoDB"))return 0;
    if(!WorldSQL("INSERT IGNORE INTO gomazing_audio_catalog_state(id) VALUES(1)"))return 0;
    if(!WorldSQL("CREATE TABLE IF NOT EXISTS gomazing_audio_tracks(id INT UNSIGNED PRIMARY KEY,account_id INT UNSIGNED NOT NULL DEFAULT 0,title VARCHAR(96) NOT NULL,artist VARCHAR(96) NOT NULL,duration_ms INT UNSIGNED NOT NULL,url VARCHAR(384) NOT NULL,media_token CHAR(48) CHARACTER SET ascii COLLATE ascii_bin NULL,file_hash CHAR(64) CHARACTER SET ascii NULL,bytes INT UNSIGNED NOT NULL DEFAULT 0,active TINYINT UNSIGNED NOT NULL DEFAULT 1,created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,UNIQUE KEY(media_token),UNIQUE KEY(account_id,file_hash),KEY(account_id,active)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4"))return 0;
    AudioReady=true;
    if(!AudioCatalogLoad())print("[audio] Invalid catalogue retained on disk; playback unavailable until /audioreload.");
    else printf("[audio] ready=1 playlist=%d",AUDIO_PLAYLIST);
    AudioPulseTimer=SetTimer("AudioPulse",500,true);return 1;
}
stock AudioPersonalLoad(p)
{
    new q[600],list[AUDIO_PLAYLIST],count;
    // Load the invoking account's durable library, never the vehicle owner's.
    mysql_format(AccountDB,q,sizeof q,"SELECT t.id FROM gomazing_audio_tracks t JOIN gomazing_audio_library l ON l.track_id=t.id AND l.account_id=%d WHERE t.active=1 AND t.account_id=%d ORDER BY l.position,t.id LIMIT %d",AccountId[p],AccountId[p],AUDIO_PLAYLIST);
    new Cache:c=mysql_query(AccountDB,q);new bool:ok=!mysql_errno(AccountDB);
    if(ok)for(new row;row<cache_num_rows()&&count<AUDIO_PLAYLIST;row++)
    {new id;cache_get_value_name_int(row,"id",id);if(AudioTrackAllowed(AccountId[p],id))list[count++]=id;}
    if(c!=MYSQL_INVALID_CACHE)cache_delete(c);if(!ok)return 0;
    AudioPersonalCount[p]=count;for(new i;i<count;i++)AudioPersonalList[p][i]=list[i];return 1;
}
stock AudioPersonalSave(p,v)
{
    return AudioSaveOrder(p,v,AudioPersonalList[p],AudioPersonalCount[p]);
}
stock AudioPersonalPlay(p,v,index)
{
    if(!AudioCanControl(p,v)||index<0||index>=AudioPersonalCount[p])return 0;
    for(new i;i<AudioPersonalCount[p];i++)if(!AudioTrackAllowed(AccountId[p],AudioPersonalList[p][i]))return 0;
    AudioStop(v);AudioQueueOwner[v]=AccountId[p];AudioCount[v]=AudioPersonalCount[p];
    for(new i;i<AudioCount[v];i++)AudioList[v][i]=AudioPersonalList[p][i];
    return AudioPlay(v,index);
}
stock AudioSendUI(p)
{
    if(!AudioSession(p))return NFClose(p);
    new v=AudioUIVehicle[p],BitStream:b=BS_New();NFMap(b,5);
    NFKeyBool(b,"isPlaying",AudioPlaying[v]);NFKeyInt(b,"repeatType",AudioRepeat[v]);NFKeyInt(b,"songId",AudioTrack(v));NFKeyInt(b,"volume",AudioVolume[v]);
    MPString(b,"songs");NFArray(b,AudioPersonalCount[p]);
    for(new i;i<AudioPersonalCount[p];i++)
    {
        new id=AudioPersonalList[p][i],owner,duration,title[97],artist[97],url[385];
        AudioCatalogRead(id,owner,duration,title,artist,url);NFMap(b,4);NFKeyText(b,"title",title);NFKeyText(b,"subtitle",artist);
        NFKeyInt(b,"songId",id);MPString(b,"duration");SpeedometerFloat(b,float(duration)/1000.0);
    }
    CefEmit(p,AUTH_BROWSER,"cef_music_player_update",b);BS_Reset(b);
    // Original component resets its clock on a changed song/index. Set time AFTER
    // delivering that status, including drag/drop and late opening of the player.
    NFMap(b,1);NFKeyInt(b,"currentDuration",AudioPosition(v));
    CefEmit(p,AUTH_BROWSER,"cef_music_player_update",b);BS_Delete(b);return 1;
}
stock AudioOpen(p)
{
    new v=GetPlayerVehicleID(p);
    if(!AudioCanControl(p,v))return AudioNotify(p,"Сядьте в автомобиль с установленной аудиосистемой.");
    // Recover an authenticated hello which arrived before initial spawning.
    // VoiceStart is idempotent and never bypasses the version/client handshake.
    if(!VoiceReady[p])VoiceStart(p);
    if(!VoiceReady[p])return AudioNotify(p,"Звуковой модуль клиента ещё не готов. Попробуйте позже.");
    if(!AudioPersonalLoad(p))return AudioNotify(p,"Не удалось загрузить ваши записи. Повторите позже.");
    if(!NFBegin(p,NF_MUSIC,v))return 1;
    AudioUIVehicle[p]=v;AudioUISerial[p]=VehicleSerial[v];AudioSendUI(p);
    new BitStream:b=BS_New();CefEmit(p,AUTH_BROWSER,"cef_music_player_show",b);BS_Delete(b);return 1;
}
stock AudioInstall(p,slot,bool:confirmed=false)
{
    if(!AudioReady||slot<0||slot>=INV_SLOTS||!AccountLogged[p]||!InventoryReady[p]||InvItem[p][slot]!=AUDIO_ITEM||InvCount[p][slot]!=1||DpsRestricted(p)||AdminJailUntil[p]>gettime())return 0;
    new v=GetPlayerVehicleID(p),owner,s;
    if(AdminAllowed(p,7))return AdminAudioInstall(p,slot,confirmed);
    if(GetPlayerState(p)!=PLAYER_STATE_DRIVER||!PVLocate(v,owner,s)||owner!=p)return AudioNotify(p,"Для установки сядьте за руль своего личного автомобиля.");
    if(AudioValid(v))return AudioNotify(p,"В этом автомобиле уже установлена аудиосистема.");
    if(!confirmed)
    {
        AudioInstallSlot[p]=slot;AudioInstallVehicle[p]=v;AudioInstallSerial[p]=VehicleSerial[v];
        WorldClose(p);AudioDialogKind[p]=1;AudioDialogSession[p]=AccountSession[p];
        return CefShowPlayerDialog(p,AUDIO_DIALOG,DIALOG_STYLE_MSGBOX,"Установка аудиосистемы","Установить аудиосистему в этот автомобиль?\nПосле установки снять её и перенести в другую машину нельзя.","Установить","Отмена");
    }
    if(AudioInstallVehicle[p]!=v||AudioInstallSerial[p]!=VehicleSerial[v])return 0;
    if(!WorldSQL("START TRANSACTION"))return 0;
    new q[384],bool:ok;mysql_format(AccountDB,q,sizeof q,"SELECT id FROM gomazing_owned_vehicles WHERE id=%d AND owner_id=%d FOR UPDATE",PVId[p][s],AccountId[p]);
    new Cache:c=mysql_query(AccountDB,q);ok=mysql_errno(AccountDB)==0&&cache_num_rows()==1;cache_delete(c);
    if(ok)
    {
        mysql_format(AccountDB,q,sizeof q,"SELECT quantity FROM gomazing_items WHERE container_type=0 AND container_id=%d AND slot=%d AND item=%d FOR UPDATE",AccountId[p],slot,AUDIO_ITEM);
        c=mysql_query(AccountDB,q);new qty;if(!mysql_errno(AccountDB)&&cache_num_rows()==1)cache_get_value_name_int(0,"quantity",qty);ok=mysql_errno(AccountDB)==0&&qty==1;cache_delete(c);
    }
    new items[INV_SLOTS],counts[INV_SLOTS];for(new i;i<INV_SLOTS;i++){items[i]=InvItem[p][i];counts[i]=InvCount[p][i];}
    ContainerRemove(items,counts,slot,1);
    if(ok){mysql_format(AccountDB,q,sizeof q,"INSERT IGNORE INTO gomazing_vehicle_audio(vehicle_id,installed_by) VALUES(%d,%d)",PVId[p][s],AccountId[p]);ok=WorldSQL(q)&&WorldAffected==1;}
    if(ok)ok=bool:SaveContainer(0,AccountId[p],items,counts)&&bool:PVAudit(p,PVId[p][s],"audio_install")&&bool:WorldAudit(p,"audio_install",PVId[p][s],AUDIO_ITEM,1);
    if(ok)ok=WorldSQL("COMMIT");
    if(!ok){WorldSQL("ROLLBACK");return AudioNotify(p,"Установка не сохранена. Предмет не потрачен.");}
    for(new i;i<INV_SLOTS;i++){InvItem[p][i]=items[i];InvCount[p][i]=counts[i];}
    AudioVehicleLoad(v,PVId[p][s],AccountId[p]);QuickSend(p);
    return AudioNotify(p,"Аудиосистема установлена. /music — записи; /audio — плеер.");
}
stock AudioGrant(p,t)
{
    if(!AdminAllowed(p,7)||t<0||t>=MAX_PLAYERS||!AccountLogged[t]||!InventoryReady[t]||!AudioReady)return 0;
    new items[INV_SLOTS],counts[INV_SLOTS];for(new i;i<INV_SLOTS;i++){items[i]=InvItem[t][i];counts[i]=InvCount[t][i];}
    if(!BagAdd(t,items,counts,AUDIO_ITEM,1))return AudioNotify(p,"У игрока нет места в инвентаре.");
    if(!WorldSQL("START TRANSACTION"))return 0;
    new bool:ok=bool:SaveContainer(0,AccountId[t],items,counts)&&bool:WorldAudit(p,"audio_grant",AccountId[t],AUDIO_ITEM,1);
    if(ok)ok=WorldSQL("COMMIT");if(!ok){WorldSQL("ROLLBACK");return AudioNotify(p,"Предмет не выдан: ошибка сохранения.");}
    for(new i;i<INV_SLOTS;i++){InvItem[t][i]=items[i];InvCount[t][i]=counts[i];}
    if(WorldUIOpen[t])WorldSend(t);QuickSend(t);AudioNotify(t,"В инвентарь добавлена аудиосистема. Используйте её, сидя за рулём личного автомобиля.");return 1;
}
stock AudioSaveSettings(v)
{
    if(AudioValid(v)&&AudioOwned[v]<0)return 1;
    new q[256];mysql_format(AccountDB,q,sizeof q,"UPDATE gomazing_vehicle_audio SET volume=%d,repeat_mode=%d WHERE vehicle_id=%d",AudioVolume[v],AudioRepeat[v],AudioOwned[v]);return WorldSQL(q);
}
stock AudioLibraryBegin(p,&savedCount)
{
    if(!WorldSQL("START TRANSACTION"))return 0;
    // This connection runs on the game thread. Web uploads hold this mutex
    // across network round trips: refuse a busy catalogue instead of pausing
    // every player until the remote transaction commits. Never continue with
    // dependent reads after a lock error (NOWAIT rolls back the statement).
    new q[384],revision;new Cache:c=mysql_query(AccountDB,"SELECT revision FROM gomazing_audio_catalog_state WHERE id=1 FOR UPDATE NOWAIT");
    new bool:ok=c!=MYSQL_INVALID_CACHE&&mysql_errno(AccountDB)==0&&cache_num_rows()==1;
    if(ok)cache_get_value_name_int(0,"revision",revision);cache_delete(c);
    if(revision!=AudioCatalogRevision)ok=false;
    if(!ok){WorldSQL("ROLLBACK");return 0;}
    mysql_format(AccountDB,q,sizeof q,"SELECT id FROM gomazing_accounts WHERE id=%d FOR UPDATE NOWAIT",AccountId[p]);
    c=mysql_query(AccountDB,q);ok=c!=MYSQL_INVALID_CACHE&&mysql_errno(AccountDB)==0&&cache_num_rows()==1;
    if(c!=MYSQL_INVALID_CACHE)cache_delete(c);
    if(!ok){WorldSQL("ROLLBACK");return 0;}
    // A locking aggregate always returns one row, including an empty library.
    // R41 can expose a failed locking SELECT as an empty cache with errno=0;
    // never mistake that for permission to run the following blocking DELETE.
    mysql_format(AccountDB,q,sizeof q,"SELECT COUNT(*) AS n FROM gomazing_audio_library WHERE account_id=%d FOR UPDATE NOWAIT",AccountId[p]);
    c=mysql_query(AccountDB,q);ok=c!=MYSQL_INVALID_CACHE&&mysql_errno(AccountDB)==0&&cache_num_rows()==1;
    if(!ok){if(c!=MYSQL_INVALID_CACHE)cache_delete(c);WorldSQL("ROLLBACK");return 0;}
    cache_get_value_name_int(0,"n",savedCount);cache_delete(c);
    return 1;
}
stock AudioLibraryPosition(p)
{
    new q[256],used[AUDIO_PLAYLIST],next;
    mysql_format(AccountDB,q,sizeof q,"SELECT position FROM gomazing_audio_library WHERE account_id=%d",AccountId[p]);
    new Cache:c=mysql_query(AccountDB,q);
    if(c==MYSQL_INVALID_CACHE||mysql_errno(AccountDB))
    {if(c!=MYSQL_INVALID_CACHE)cache_delete(c);return -1;}
    for(new r;r<cache_num_rows();r++)
    {
        new position=-1;cache_get_value_name_int(r,"position",position);
        if(position>=0&&position<AUDIO_PLAYLIST){used[position]=1;if(position>=next)next=position+1;}
    }
    cache_delete(c);
    if(next<AUDIO_PLAYLIST)return next;
    for(new i;i<AUDIO_PLAYLIST;i++)if(!used[i])return i;
    return -1;
}
stock AudioSaveOrder(p,v,const order[],length,changed=0,bool:removed=false)
{
    if(length<0||length>AUDIO_PLAYLIST)return 0;
    new savedCount;if(!AudioLibraryBegin(p,savedCount))return 0;
    new expected=length+(changed?(removed?1:-1):0);
    if(savedCount!=expected){WorldSQL("ROLLBACK");return 0;}
    // Saving a stale game UI must not erase a recently uploaded or added track.
    new q[384];
    mysql_format(AccountDB,q,sizeof q,"SELECT track_id FROM gomazing_audio_library WHERE account_id=%d",AccountId[p]);
    new Cache:c=mysql_query(AccountDB,q),bool:ok=c!=MYSQL_INVALID_CACHE&&!mysql_errno(AccountDB)&&cache_num_rows()==savedCount;
    if(!ok){if(c!=MYSQL_INVALID_CACHE)cache_delete(c);WorldSQL("ROLLBACK");return 0;}
    for(new r;r<savedCount&&ok;r++)
    {
        new id;cache_get_value_name_int(r,"track_id",id);
        if(id==changed&&removed)continue;
        if(!AudioTrackAllowed(AccountId[p],id)){ok=false;break;}
        new bool:found;for(new i;i<length;i++)if(order[i]==id){found=true;break;}
        if(!found)ok=false;
    }
    cache_delete(c);
    // A comma, two positive 32-bit IDs and a two-digit position fit in 28 bytes per row.
    new ids[AUDIO_PLAYLIST*12+1],key[16],positions[AUDIO_PLAYLIST*28+1],row[40];
    for(new i;i<length&&ok;i++)
    {
        new id=order[i];
        if(!AudioTrackAllowed(AccountId[p],id)){ok=false;break;}
        format(key,sizeof key,"%s%d",i?",":"",id);strcat(ids,key,sizeof ids);
        format(row,sizeof row,"%s(%d,%d,%d)",i?",":"",AccountId[p],id,i);strcat(positions,row,sizeof positions);
    }
    if(ok&&length)
    {
        mysql_format(AccountDB,q,sizeof q,"SELECT id FROM gomazing_audio_tracks WHERE id IN (%s) AND active=1 AND (account_id=0 OR account_id=%d)",ids,AccountId[p]);
        c=mysql_query(AccountDB,q);ok=c!=MYSQL_INVALID_CACHE&&!mysql_errno(AccountDB)&&cache_num_rows()==length;
        if(c!=MYSQL_INVALID_CACHE)cache_delete(c);
    }
    if(ok)
    {
        mysql_format(AccountDB,q,sizeof q,"DELETE FROM gomazing_audio_library WHERE account_id=%d",AccountId[p]);ok=WorldSQL(q);
    }
    if(ok&&length)
    {
        new insert[sizeof positions+80];
        mysql_format(AccountDB,insert,sizeof insert,"INSERT INTO gomazing_audio_library(account_id,track_id,position) VALUES %s",positions);
        ok=WorldSQL(insert)&&WorldAffected==length;
    }
    if(ok)
    {
        if(!v)ok=bool:WorldAudit(p,"portable_music_playlist",AccountId[p],length,0);
        else if(AudioOwned[v]>0)ok=bool:PVAudit(p,AudioOwned[v],"audio_playlist");
        else ok=bool:WorldAudit(p,"temp_audio_playlist",v,VehicleSerial[v],0);
    }
    if(ok)ok=WorldSQL("COMMIT");if(!ok)WorldSQL("ROLLBACK");return ok;
}
stock AudioPlay(v,index)
{
    if(index<0||index>=AudioCount[v])return 0;
    AudioIndex[v]=index;AudioOffset[v]=0;AudioStarted[v]=GetTickCount();AudioPlaying[v]=true;AudioResync(v);return 1;
}
stock AudioAction(p)
{
    if(!AudioSession(p))return NFClose(p);
    new v=AudioUIVehicle[p],action=NFGetInt(0,"action",-1),data=NFChild(0,"data"),value=data>=0?NFValue[data]:-1;
    if(action==14)return NFClose(p);
    if(action<0||action>14)return 0;
    if(action==0||action==12)
    {
        if(data<0)return 0;
        if(NFType[data]==NF_NUMBER)
        {
            new Float:f=Float:NFValue[data];
            if(f<0.0||f>=2147483648.0)return 0;
            value=floatround(f,floatround_floor);
        }
        else if(NFType[data]!=NF_INTEGER)return 0;
    }
    else if(action==1||action==3||action==4||action==5)
        if(data<0||NFType[data]!=NF_INTEGER)return 0;
    switch(action)
    {
        case 0:
        {
            if(value<0||value>100)return 0;
            if(value==AudioVolume[v])return 1;
            new old=AudioVolume[v];AudioVolume[v]=value;
            if(!AudioSaveSettings(v)){AudioVolume[v]=old;return AudioNotify(p,"Громкость не сохранена.");}
            for(new l;l<MAX_PLAYERS;l++)if(AudioListening(l,v))
            {new BitStream:b=BS_New();BS_WriteValue(b,PR_UINT8,17,PR_UINT16,AUDIO_CHANNEL_BASE+v,PR_FLOAT,float(value)/100.0);VoiceSend(l,b);BS_Delete(b);}
        }
        case 1:if(!AudioPersonalPlay(p,v,value))return 0;
        case 2:{AudioStop(v);new old=AudioRepeat[v];AudioRepeat[v]=0;if(old&&!AudioSaveSettings(v)){AudioRepeat[v]=old;AudioNotify(p,"Режим повтора не сохранён.");}}
        case 3:
        {
            if(value<0||value>2)return 0;
            if(value==AudioRepeat[v])return 1;
            new old=AudioRepeat[v];AudioRepeat[v]=value;if(!AudioSaveSettings(v))AudioRepeat[v]=old;
        }
        case 4,5:
        {
            new i=-1;for(new n;n<AudioPersonalCount[p];n++)if(AudioPersonalList[p][n]==value)i=n;
            if(i<0||!AudioPersonalPlay(p,v,i))return 0;
        }
        case 6:
        {
            if(AudioIndex[v]<0){if(!AudioPersonalPlay(p,v,0))return AudioNotify(p,"Добавьте запись через /music.");}
            else {AudioOffset[v]=AudioPosition(v);AudioPlaying[v]=!AudioPlaying[v];AudioStarted[v]=GetTickCount();AudioResync(v);}
        }
        case 7,8:
        {
            new a=NFChild(data,"shuffle"),list[AUDIO_PLAYLIST];
            if(a<0||NFType[a]!=NF_ARRAY||NFValue[a]!=AudioPersonalCount[p])return 0;
            for(new i;i<AudioPersonalCount[p];i++)
            {
                new t=NFAt(a,i);if(t<0||NFType[t]!=NF_INTEGER)return 0;
                new id=NFValue[t],found;for(new j;j<AudioPersonalCount[p];j++)if(AudioPersonalList[p][j]==id)found=1;
                if(!found||id<1)return 0;
                for(new j;j<i;j++)if(list[j]==id)return 0;
                list[i]=id;
            }
            for(new i;i<AudioPersonalCount[p];i++)AudioPersonalList[p][i]=list[i];
            if(action==7)AudioStop(v);
        }
        case 9:if(!AudioPersonalSave(p,v))return AudioNotify(p,"Не удалось сохранить порядок записей.");
        case 10,11:if(!AudioPersonalLoad(p))return AudioNotify(p,"Не удалось загрузить записи.");
        case 12:
        {
            new id=AudioTrack(v);if(!id||value<0||value>=AudioTrackDuration(id))return 0;
            AudioOffset[v]=value;AudioStarted[v]=GetTickCount();AudioResync(v);
        }
        case 13:return AudioNotify(p,"Загрузите MP3 в личном кабинете GOMAZING → Ваша музыка. Запись появится автоматически.");
    }
    for(new viewer;viewer<MAX_PLAYERS;viewer++)if(AudioUIVehicle[viewer]==v&&AudioSession(viewer))AudioSendUI(viewer);
    return 1;
}
stock AudioMusicMenu(p,page=0)
{
    new v=GetPlayerVehicleID(p);if(!AudioCanControl(p,v))return AudioNotify(p,"Сядьте в автомобиль с аудиосистемой.");
    if(!AudioPersonalLoad(p))return 1;
    if(NFMode[p])NFClose(p);new content[6000],total;
    if(AudioCatalogCache==MYSQL_INVALID_CACHE)return 0;
    new Cache:previous=AudioCatalogEnter();
    for(new row;row<AudioCatalogRows;row++)if(AudioCatalogListRow(AccountId[p],row))total++;
    if(page<0)page=0;
    if(page>0&&page*18>=total)page=(total-1)/18;
    AudioMenuPage[p]=page;AudioRowCount[p]=0;new skip=page*18;
    for(new row;row<AudioCatalogRows;row++)
    {
        new id=AudioCatalogListRow(AccountId[p],row);if(!id)continue;
        if(skip){skip--;continue;}
        if(AudioRowCount[p]>=18)break;
        new has;for(new i;i<AudioPersonalCount[p];i++)if(AudioPersonalList[p][i]==id)has=1;
        new title[97],artist[97];cache_get_value_index(row,3,title);cache_get_value_index(row,4,artist);
        new line[250];format(line,sizeof line,"%s\t%s\t%s\n",title,artist,has?"Удалить":"Добавить");strcat(content,line,sizeof content);AudioRows[p][AudioRowCount[p]++]=id;
    }
    AudioCatalogLeave(previous);
    if(!AudioRowCount[p])return AudioNotify(p,"Загрузите MP3 в личном кабинете GOMAZING → Ваша музыка. /audiohelp — справка.");
    if(page>0){strcat(content,"Назад\t\t\n",sizeof content);AudioRows[p][AudioRowCount[p]++]=-1;}
    if((page+1)*18<total){strcat(content,"Далее\t\t\n",sizeof content);AudioRows[p][AudioRowCount[p]++]=-2;}
    AudioUIVehicle[p]=v;AudioUISerial[p]=VehicleSerial[v];AudioDialogKind[p]=2;AudioDialogSession[p]=AccountSession[p];
    return CefShowPlayerDialog(p,AUDIO_DIALOG,DIALOG_STYLE_TABLIST,"Мои аудиозаписи",content,"Выбрать","Закрыть");
}
stock AudioLibraryToggle(p,v,id)
{
    if(!AudioCanControl(p,v)||!AudioTrackAllowed(AccountId[p],id)||!AudioPersonalLoad(p))return 0;
    new found=-1;for(new i;i<AudioPersonalCount[p];i++)if(AudioPersonalList[p][i]==id)found=i;
    if(found<0&&AudioPersonalCount[p]>=AUDIO_PLAYLIST)return AudioNotify(p,"В плейлисте доступно до 20 записей.");
    new order[AUDIO_PLAYLIST],length;
    for(new i;i<AudioPersonalCount[p];i++)if(i!=found)order[length++]=AudioPersonalList[p][i];
    if(found<0)order[length++]=id;
    if(!AudioSaveOrder(p,v,order,length,id,found>=0))return AudioNotify(p,"Изменение не сохранено.");
    return AudioMusicMenu(p,AudioMenuPage[p]);
}
stock AudioDialogResponse(p,button,item)
{
    new kind=AudioDialogKind[p];AudioDialogKind[p]=0;
    CefDialogId[p]=-1;CefDialogWire[p]=0;new BitStream:b=BS_New();CefEmit(p,AUTH_BROWSER,"cef_dialogs_close",b);BS_Delete(b);CefReleaseIdle(p);
    if(button!=1||AudioDialogSession[p]!=AccountSession[p]||!AccountLogged[p])return 1;
    if(kind==1)return AudioInstall(p,AudioInstallSlot[p],true);
    new v=AudioUIVehicle[p];
    if(kind==2&&v>0&&v<MAX_VEHICLES&&AudioUISerial[p]==VehicleSerial[v]&&item>=0&&item<AudioRowCount[p]&&AudioCanControl(p,v))
    {
        new id=AudioRows[p][item];
        if(id<0)return AudioMusicMenu(p,AudioMenuPage[p]+(id==-1?-1:1));
        return AudioLibraryToggle(p,v,id);
    }
    return 1;
}
stock AudioCommand(p,const cmd[],const input[],offset)
{
    if(!strcmp(cmd,"/audio",true))return AudioOpen(p);
    if(!strcmp(cmd,"/music",true))return AudioMusicMenu(p);
    if(!strcmp(cmd,"/giveaudio",true))
    {new t;if(!AdminAllowed(p,7))return 1;if(!ReadInt(input,offset,t))return AudioNotify(p,"/giveaudio ID — выдать аудиосистему в инвентарь.");AudioGrant(p,t);return 1;}
    if(!strcmp(cmd,"/audioreload",true))
    {if(!AdminAllowed(p,7))return 1;return AudioNotify(p,AudioCatalogLoad()?"Каталог MP3 загружен. /music — добавить записи в свой плейлист.":"Файл каталога повреждён. Предыдущий каталог сохранён.");}
    if(!strcmp(cmd,"/audiohelp",true))return CefShowPlayerDialog(p,AUDIO_DIALOG+1,DIALOG_STYLE_MSGBOX,"Аудиосистема",
        "Сядьте за руль личного автомобиля. TAB → аудиосистема → Использовать → подтвердить установку.\n/music — добавить или удалить запись; /audio — оригинальный плеер Amazing.\nПлеер: выбор песни, пауза, стоп, перемотка, громкость, повтор, перемешивание и сохранение порядка.\nУстановленную систему нельзя перенести в другую машину. Музыка слышна рядом с автомобилем.\nАдмин 7: /giveaudio ID; /audioreload.\nСвои MP3: личный кабинет GOMAZING → Ваша музыка. Записи появляются автоматически.\nЛимит списка 20 и дальность 30 м — правила GOMAZING. Управлять музыкой можно с любого места в автомобиле.","Закрыть","");
    return 0;
}
forward AudioPulse();
public AudioPulse()
{
    if(!AudioReady)return 1;
    if(!AccountHostPumpSeen||GetTickCount()-AccountHostPumpAt>250)AudioCatalogPump();
    new now=gettime();
    if(now>=AudioNextPoll){AudioNextPoll=now+5;AudioCatalogPoll();}
    AudioCatalogRefreshQueues();
    for(new v=1;v<MAX_VEHICLES;v++)if(AudioOwned[v])
    {
        if(!AudioValid(v)){AudioVehicleDestroy(v);continue;}
        if(AudioPlaying[v])
        {
            new id=AudioTrack(v);if(!AudioTrackAllowed(AudioQueueOwner[v],id))AudioStop(v);
            else if(AudioPosition(v)>=AudioTrackDuration(id))
            {
                if(AudioRepeat[v]==1)AudioPlay(v,AudioIndex[v]);
                else if(AudioIndex[v]+1<AudioCount[v])AudioPlay(v,AudioIndex[v]+1);
                else if(AudioRepeat[v]==2)AudioPlay(v,0);else AudioStop(v);
                for(new i;i<PerfConnectedCount;i++)
                {
                    new p=PerfConnected[i];if(AudioUIVehicle[p]==v&&AudioSession(p))AudioSendUI(p);
                }
                continue; // Play or stop has already reconciled this source.
            }
        }
        // AudioStop clears the listeners and labels before setting the source idle.
        if(AudioIndex[v]>=0)AudioResync(v,false);
    }
    for(new i;i<PerfConnectedCount;i++)
    {
        new p=PerfConnected[i];if(NFMode[p]==NF_MUSIC&&!AudioSession(p))NFClose(p);
    }
    return 1;
}

stock AudioShutdown()
{
    if(AudioPulseTimer)KillTimer(AudioPulseTimer);AudioPulseTimer=0;
    AudioCatalogCancelCandidate();
    for(new v=1;v<MAX_VEHICLES;v++)if(AudioOwned[v])AudioStop(v);
    AudioReady=false;return 1;
}
