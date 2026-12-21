using System.Net;
using System.Text.Json;
using System.Text;
using System.Net.Http;
static void Require(bool condition){if(!condition)throw new Exception("Assertion failed");}
static JsonElement Input(string url,string[] entities,string token="fake-test-only") =>
 JsonSerializer.SerializeToElement(new{url,entities,token});
Require(Connections.TryHttps("https://home.example.test:8123",true,out _));
Require(!Connections.TryHttps("http://home.example.test",true,out _));
Require(!Connections.TryHttps("https://user:secret@home.example.test",true,out _));
Require(!Connections.TryHttps("https://home.example.test?x=1",true,out _));
var fake=new Fake(HttpStatusCode.OK);
var result=await Connections.ReadAsync(Input("https://home.example.test",["sensor.test","sensor.test"]),CancellationToken.None,fake);
Require(fake.Calls==1&&result.Count==1&&result[0].entity=="sensor.test"&&result[0].state=="23.5");
var invalid=new Fake(HttpStatusCode.OK);
try{await Connections.ReadAsync(Input("https://home.example.test",["a/../b"]),CancellationToken.None,invalid);throw new Exception("Validation failed");}catch(ArgumentException){}
Require(invalid.Calls==0);
var denied=new Fake(HttpStatusCode.Unauthorized);
try{await Connections.ReadAsync(Input("https://home.example.test",["sensor.test"]),CancellationToken.None,denied);throw new Exception("Expected error");}catch(HttpRequestException){}
Require(denied.Calls==1);
var redirect=new Fake(HttpStatusCode.Found);
try{await Connections.ReadAsync(Input("https://home.example.test",["sensor.test"]),CancellationToken.None,redirect);throw new Exception("Expected error");}catch(HttpRequestException){}
Require(redirect.Calls==1);
Console.WriteLine("Native HA API request validation, deduplication, GET/Auth, status and redirect handling OK");
class Fake(HttpStatusCode status):HttpMessageHandler{
 public int Calls {get;private set;}
 protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request,CancellationToken cancellationToken){
  Calls++;
  if(request.Method!=HttpMethod.Get||request.RequestUri!.AbsoluteUri!="https://home.example.test/api/states/sensor.test"||request.Headers.Authorization?.Scheme!="Bearer"||request.Headers.Authorization.Parameter!="fake-test-only")
   throw new Exception("Unexpected request");
  return Task.FromResult(new HttpResponseMessage(status){Content=new StringContent("{\"entity_id\":\"sensor.test\",\"state\":\"23.5\",\"attributes\":{\"secret\":\"discarded\"}}",Encoding.UTF8,"application/json")});
 }
}
