static void *q_alloc(size_t size) {
    uintptr_t *cursor=(uintptr_t*)0x300000000ULL;
    uintptr_t position=*cursor ? *cursor : 0x300000008ULL;
    uintptr_t end=position+((size+7)&~(size_t)7);
    if(end>0x300008000ULL) sol_panic();
    *cursor=end;
    return (void*)position;
}
void *malloc(size_t n){return q_alloc(n);}
void free(void *p){(void)p;}
void exit(int code){(void)code;sol_panic();__builtin_unreachable();}

void *memcpy(void *dst,const void *src,size_t n){sol_memcpy(dst,src,n);return dst;}
