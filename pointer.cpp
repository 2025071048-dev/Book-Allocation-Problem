#include<iostream>
using namespace std;
int print(int *a){
    return *a;
}
int main(){
    int a=5;
    cout<<print(&a);
    return 0;
}