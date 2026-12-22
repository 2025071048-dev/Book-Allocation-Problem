#include<iostream>
using namespace std;
// int min=INT_MAX;
int search(vector<int>&v, int *i, int *j, int *min){
    int mid,sum=0,std=2,idx=1,ans;
    
    if(*i > (*j)){
        return *min;
    }
    if(std > v.size()){
        return -1;
    }
    // while(j>i){
        mid=(*i + (*j))/2;
        for(int k=0; k<v.size(); k++){
            sum=sum+v[k];
            if(sum>mid){
                idx++;
                k--;
                sum=0;
            }
            if(idx>std){
                *i=mid+1;
                return search(v,i,j,min);
            }
        }
        if(mid<*min){
            *min=mid;
        }
        *j=mid-1;
        return search(v,i,j,min);
}
int main(){
    vector<int> v = {1, 1, 1, 1000};
    int i=0,j=0;
    for(int k=0; k<v.size(); k++){
        j=j+v[k];
    }
    int min=INT_MAX;
    cout<<search(v,&i,&j,&min);
    return 0;
}
